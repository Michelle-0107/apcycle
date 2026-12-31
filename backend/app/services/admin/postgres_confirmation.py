"""Locked PostgreSQL evidence and conditional writes for Admin batch confirmation."""
from app.services.admin.errors import ApiError
from app.services.admin.postgres_reassignment import LockedRows, Notifications, indexed, keys
from app.services.admin.recycling import require
from app.services.admin.storage import MemoryRepo


class BatchRows(LockedRows):
    def save(self, key, row):
        self.db.execute("""
            UPDATE public.recycling_batches SET status='CONFIRMED', confirmed_at=%(confirmed_at)s,
                confirmed_by_admin_id=%(confirmed_by_admin_id)s, version=%(version)s
            WHERE id=%(id)s AND status='PENDING_ADMIN' AND version=%(expected)s
              AND tech_id <> %(confirmed_by_admin_id)s
        """, {**row, "expected":self.rows[key]["version"]})
        require(self.db.rowcount == 1)


class ItemRows(LockedRows):
    def save(self, key, row):
        self.db.execute("""
            UPDATE public.ewaste_items SET status='RECYCLED', recycled_at=%(recycled_at)s,
                updated_at=%(updated_at)s, version=%(version)s
            WHERE id=%(id)s AND batch_id=%(batch_id)s AND status='AWAITING_BATCH'
              AND version=%(expected)s
        """, {**row, "expected":self.rows[key]["version"]})
        require(self.db.rowcount == 1)


class ReceiptRows(LockedRows):
    def save(self, key, row):
        self.db.execute("""
            UPDATE public.electronic_recycle_receipts
            SET status_stamp='CONFIRMED', confirmed_at=%(confirmed_at)s
            WHERE id=%(id)s AND batch_id=%(batch_id)s AND status_stamp='PENDING_ADMIN'
        """, row)
        require(self.db.rowcount == 1)


class BatchScope:
    """Lock existing evidence and compare with the submitted JSON snapshots."""
    def __init__(self, tx, batch_id):
        db = tx.db
        self.instant = tx.instant
        self.record = tx.record
        self.notifications = Notifications(db)
        batches = indexed(db.execute("""
            SELECT * FROM public.recycling_batches
            WHERE id=ANY(%s::uuid[]) OR batch_code=ANY(%s::text[]) FOR UPDATE NOWAIT
        """, keys([batch_id])))
        if not batches:
            raise ApiError(400, "Unknown batch.")
        key, batch = next(iter(batches.items()))
        require(batch["status"] == "PENDING_ADMIN")
        self.batches = BatchRows(db,batches)
        self.receipts = ReceiptRows(db,indexed(db.execute("""
            SELECT * FROM public.electronic_recycle_receipts WHERE batch_id=%s FOR UPDATE NOWAIT
        """,(key,))))
        directory = indexed(db.execute("""
            SELECT id,recycler_code FROM public.authorized_recyclers WHERE id=%s FOR SHARE NOWAIT
        """,(batch["recycler_id"],)))
        self.recyclers = MemoryRepo({r["recycler_code"]:r for r in directory.values()})
        items = indexed(db.execute("""
            SELECT * FROM public.ewaste_items WHERE batch_id=%s ORDER BY id FOR UPDATE NOWAIT
        """,(key,)))
        require(items)
        self.inventory = ItemRows(db,items)
        ids = list(items)
        # Check other frozen submissions in SQL without loading their photos or JSON into Python.
        duplicate = db.execute("""
            SELECT 1 FROM public.recycling_batches b
            CROSS JOIN LATERAL jsonb_array_elements(b.item_snapshots) AS f(item)
            WHERE b.id<>%s AND f.item->>'item_code'=ANY(%s::text[]) LIMIT 1
        """,(key,[r["item_code"] for r in items.values()])).fetchone()
        require(not duplicate)
        materials = db.execute("""
            SELECT * FROM public.item_material_breakdowns WHERE ewaste_item_id=ANY(%s::uuid[])
            ORDER BY ewaste_item_id FOR SHARE NOWAIT
        """,(ids,))
        self.materials = MemoryRepo({str(r["ewaste_item_id"]):r for r in materials})
        self.repair_tracks = MemoryRepo(indexed(db.execute("""
            SELECT * FROM public.item_repair_tracks WHERE ewaste_item_id=ANY(%s::uuid[])
            ORDER BY id FOR SHARE NOWAIT
        """,(ids,))))
        links = indexed(db.execute("""
            SELECT l.* FROM public.handover_items l JOIN public.handovers h ON h.id=l.handover_id
            WHERE l.ewaste_item_id=ANY(%s::uuid[]) AND h.status='AWAITING'
            ORDER BY l.id FOR SHARE OF l,h NOWAIT
        """,(ids,)))
        self.handover_items = MemoryRepo(links)
        self.handovers = MemoryRepo({r["handover_id"]:{"status":"AWAITING"} for r in links.values()})
