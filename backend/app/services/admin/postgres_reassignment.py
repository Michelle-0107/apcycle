"""Locked, transaction-local selection for the shared reassignment rules."""
from uuid import UUID

from app.services.admin.errors import ApiError
from app.services.admin.reassignment import check
from app.services.admin.storage import MemoryRepo


def keys(values):
    # Public codes and canonical internal keys can refer to the same row.
    internal = []
    for value in values:
        if "\x00" in value:
            raise ApiError(400, "Unknown record.")
        try:
            uid = UUID(value)
        except ValueError:
            continue
        if str(uid) == value:
            internal.append(uid)
    return internal, values


def indexed(cursor):
    # The domain represents UUIDs as strings, including JSONB/audit references.
    return {str(row["id"]): {k:str(v) if isinstance(v,UUID) else v for k,v in row.items()}
            for row in cursor}


class LockedRows(MemoryRepo):
    """Reuse read-only lookup semantics over the locked subset, write through to SQL."""
    def __init__(self, db, rows=None):
        super().__init__(rows or {})
        self.db = db


class Handovers(LockedRows):
    def save(self, key, row):
        if key in self.rows:
            self.db.execute("""
                UPDATE public.handovers SET assigned_tech_id=%(assigned_tech_id)s,
                    reassigned_by_admin_id=%(reassigned_by_admin_id)s,
                    reassignment_reason=%(reassignment_reason)s, version=%(version)s
                WHERE id=%(id)s AND status='AWAITING' AND version=%(old)s
            """, {**row,"old":self.rows[key]["version"]})
        else:
            self.db.execute("""
                INSERT INTO public.handovers
                  (id,handover_code,origin,source_tech_id,assigned_tech_id,
                   reassigned_by_admin_id,reassignment_reason,submitted_at)
                VALUES (%(id)s,%(handover_code)s,'ADMIN_REASSIGN',%(source_tech_id)s,
                        %(assigned_tech_id)s,%(reassigned_by_admin_id)s,
                        %(reassignment_reason)s,%(submitted_at)s)
                ON CONFLICT (handover_code) DO NOTHING
            """,row)
        check(self.db.rowcount == 1)


class Items(LockedRows):
    def save(self, key, row):
        self.db.execute("""
            UPDATE public.ewaste_items SET owner_tech_id=%(owner_tech_id)s,
                sla_due_at=%(sla_due_at)s, updated_at=%(updated_at)s, version=%(version)s
            WHERE id=%(id)s AND version=%(old)s AND batch_id IS NULL
        """,{**row,"old":self.rows[key]["version"]})
        check(self.db.rowcount == 1)


class Links(LockedRows):
    def save(self, key, row):
        self.db.execute("""
            INSERT INTO public.handover_items (id,handover_id,ewaste_item_id)
            VALUES (%(id)s,%(handover_id)s,%(ewaste_item_id)s)
        """,row)


class Notifications(LockedRows):
    def save(self, key, row):
        # Discover capabilities once per transaction, never reuse across projects.
        if not hasattr(self, "insert_sql"):
            optional = {r["attname"] for r in self.db.execute("""
                SELECT attname FROM pg_catalog.pg_attribute
                WHERE attrelid='public.notifications'::regclass
                  AND NOT attisdropped AND attname IN ('category','ref_id')
            """)}
            columns = ["id", "recipient_account_id", "notification_type", "title",
                       "message", "created_at", "target_url"]
            columns.extend(name for name in ("category", "ref_id") if name in optional)
            placeholders = ", ".join(f"%({name})s" for name in columns)
            self.insert_sql = f"INSERT INTO public.notifications ({', '.join(columns)}) VALUES ({placeholders})"
        self.db.execute(self.insert_sql, row)


class TransferScope:
    def __init__(self, tx, body):
        db = self.db = tx.db
        self.instant = tx.instant
        self.record = tx.record
        self.notifications = Notifications(db)
        selected = {}
        if body.targetType == "HANDOVER":
            selected = indexed(db.execute("""
                SELECT * FROM public.handovers
                WHERE id=ANY(%s::uuid[]) OR handover_code=ANY(%s::text[])
                ORDER BY id FOR UPDATE NOWAIT
            """,keys(body.ids)))
            # Lock all members, including any orphaned submitted item on a
            # selected Collector shift, so missing membership cannot be ignored.
            ids = list(selected)
            where = """EXISTS (SELECT 1 FROM public.handover_items l
                         WHERE l.ewaste_item_id=i.id AND l.handover_id=ANY(%s::uuid[]))
                OR (i.status='HANDOVER_SUBMITTED' AND EXISTS (
                    SELECT 1 FROM public.handovers h WHERE h.id=ANY(%s::uuid[])
                      AND h.booth_slot_id=i.booth_slot_id AND h.collector_id=i.collected_by_collector_id))"""
            params = (ids,ids)
        else:
            where = "i.id=ANY(%s::uuid[]) OR i.item_code=ANY(%s::text[])"
            params = keys(body.ids)
        items = indexed(db.execute("""
            SELECT i.id,i.item_code,i.status,i.owner_tech_id,i.collected_by_collector_id,
                   i.booth_slot_id,i.batch_id,i.sla_due_at,i.sla_evaluated,i.sla_met,
                   i.sla_evaluated_at,i.disposed_by_tech_id,i.version
            FROM public.ewaste_items i WHERE """ + where + " ORDER BY i.id FOR UPDATE NOWAIT", params))
        links = indexed(db.execute("""
            SELECT l.* FROM public.handover_items l
            JOIN public.handovers h ON h.id=l.handover_id
            WHERE h.status='AWAITING' AND l.ewaste_item_id=ANY(%s::uuid[])
            ORDER BY l.id FOR UPDATE OF l NOWAIT
        """,(list(items),)))
        # Include other pending links for conflict detection, without treating
        # historical confirmed Collector links as pending.
        for link in links.values():
            selected.setdefault(link["handover_id"],{"status":"AWAITING"})
        self.handovers = Handovers(db,selected)
        self.inventory = Items(db,items)
        self.handover_items = Links(db,links)

        target_ids, codes = keys([body.techId])
        holders = {row.get("assigned_tech_id") for row in selected.values()}
        holders.update(row["owner_tech_id"] for row in items.values())
        target_ids.extend(UUID(key) for key in holders if key)
        self.accounts = MemoryRepo(indexed(db.execute("""
            SELECT id, role, status, account_code FROM public.accounts
            WHERE id=ANY(%s::uuid[]) OR account_code=ANY(%s::text[])
            ORDER BY id FOR SHARE NOWAIT
        """,(target_ids,codes))))

    def allocate_handover_code(self):
        n = self.db.execute("SELECT nextval('public.seq_handover_code') AS n").fetchone()["n"]
        check(n <= 9999999, "Handover code range exhausted.")
        return f"HND-{n:03d}"
