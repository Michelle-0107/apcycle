"""PostgreSQL schedule transaction. Reuse the same deadline and decision rules as MemoryStore."""
from psycopg import sql

from app.services.admin.errors import ApiError
from app.services.admin.moderation import LIVE
from app.services.admin.postgres_reassignment import LockedRows, Notifications, indexed, keys
from app.services.admin.storage import MemoryRepo


class Updates(LockedRows):
    """Write only the named mutable fields of previously locked rows."""
    def __init__(self, db, rows, table, columns, key="id"):
        super().__init__(db,rows)
        self.fields = columns.split()
        self.statement = sql.SQL("UPDATE public.{} SET {} WHERE {}=%s").format(
            sql.Identifier(table),
            sql.SQL(", ").join(sql.SQL("{}=%s").format(sql.Identifier(c)) for c in self.fields),
            sql.Identifier(key))

    def save(self,key,row):
        if key not in self.rows:
            raise ApiError(409,"Locked record unavailable.")
        self.db.execute(self.statement, [row[c] for c in self.fields]+[key])
        if self.db.rowcount != 1:
            raise ApiError(409,"Record changed.")
        super().save(key,row)


class Penalties(LockedRows):
    def save(self,key,row):
        self.db.execute("""
            INSERT INTO public.staff_ops_ledger_entries
              (id,transaction_group_id,staff_account_id,booth_slot_id,entry_type,amount,
               debit_account,credit_account,created_at)
            VALUES (%(id)s,%(transaction_group_id)s,%(staff_account_id)s,%(booth_slot_id)s,
                    %(entry_type)s,%(amount)s,%(debit_account)s,%(credit_account)s,%(created_at)s)
        """,{"booth_slot_id":None,**row})
        super().save(key,row)


class PendingPhotos(LockedRows):
    def __init__(self, db, rows, delivery):
        super().__init__(db, rows)
        self.accepts = delivery.accepts_photo if delivery is not None else None

    def remove(self,key):
        row = self.rows[key]
        if self.accepts is not None and not self.accepts(
                row["storage_key"], row["queue_ticket_id"], row["collector_id"]):
            raise ApiError(409, "Pending photo does not match this ticket and Collector.")
        self.db.execute("DELETE FROM public.pending_photos WHERE id=%s AND version=%s",
                        (key,self.rows[key]["version"]))
        if self.db.rowcount != 1:
            raise ApiError(409,"Pending photo changed.")
        super().remove(key)


def emergency_slots(db, week=None):
    return {str(row["id"]) for row in db.execute("""
            SELECT s.id FROM public.booth_slots s WHERE (%s::uuid IS NULL OR s.weekly_roster_id=%s) AND s.status='CLAIMED'
            AND EXISTS (SELECT 1 FROM public.audit_logs a
              WHERE a.target_entity_id=s.id AND a.target_entity_type='BOOTH_SLOT'
              AND a.event_type='SLOT_REASSIGNED' AND a.after_data->>'collector_id'=s.collector_id::text
              AND a.created_at>=s.starts_at-interval '30 minutes'
              AND a.created_at<s.starts_at+interval '15 minutes')
        """,(week,week))}


class ScheduleScope:
    def __init__(self, tx, slot_id, backup):
        db=self.db=tx.db
        self.instant=tx.instant
        self.record=tx.record
        self.enqueue=tx.enqueue
        self.notifications=Notifications(db)
        weeks=indexed(db.execute("""
            SELECT w.* FROM public.weekly_rosters w JOIN public.booth_slots s ON s.weekly_roster_id=w.id
            WHERE s.id=ANY(%s::uuid[]) OR s.slot_code=ANY(%s::text[]) FOR UPDATE OF w NOWAIT
        """,keys([slot_id])))
        if not weeks:
            raise ApiError(400,"Unknown booth slot.")
        week=next(iter(weeks))
        self.weeks=Updates(db,weeks,"weekly_rosters","empty_slots_at_lock locked_at")
        slots=indexed(db.execute("""
            SELECT * FROM public.booth_slots WHERE weekly_roster_id=%s ORDER BY id FOR UPDATE NOWAIT
        """,(week,)))
        ids=list(slots)
        self.roster=Updates(db,slots,"booth_slots",
            "collector_id status closed_reason confirmed_opening_at active_checkin_code checkin_code_expires_at updated_at")
        self.drops=Updates(db,indexed(db.execute("""
            SELECT * FROM public.slot_drop_requests WHERE booth_slot_id=ANY(%s::uuid[])
            AND status='PENDING' ORDER BY id FOR UPDATE NOWAIT
        """,(ids,))),"slot_drop_requests",
            "status reviewed_at reviewed_by_admin_id reassigned_collector_id decision_reason")
        # A locked replacement after the normal confirmation deadline remains
        # eligible until T+15, even in a new process. Use business time, not updated_at.
        self.emergency_ready=emergency_slots(db, week)
        self.settings=db.execute("""SELECT collector_no_show_stake_penalty FROM public.system_settings
            WHERE singleton_guard""").fetchone()
        self.ledger=Penalties(db,indexed(db.execute("""
            SELECT id,staff_account_id,booth_slot_id,entry_type FROM public.staff_ops_ledger_entries
            WHERE booth_slot_id=ANY(%s::uuid[]) AND entry_type='NO_SHOW_PENALTY'
        """,(ids,))))
        bookings=indexed(db.execute("""
            SELECT * FROM public.priority_bookings WHERE booth_slot_id=ANY(%s::uuid[])
            AND status='CONFIRMED' ORDER BY id FOR UPDATE NOWAIT
        """,(ids,)))
        self.bookings=Updates(db,bookings,"priority_bookings","status cancelled_at cancellation_type updated_at")
        tickets=indexed(db.execute("""
            SELECT * FROM public.queue_tickets WHERE booth_slot_id=ANY(%s::uuid[])
            AND status::text=ANY(%s::text[]) ORDER BY id FOR UPDATE NOWAIT
        """,(ids,sorted(LIVE))))
        self.tickets=Updates(db,tickets,"queue_tickets",
            "status skip_lock_resumed_at skip_lock_accumulated_ms updated_at version")
        self.pending_photos=PendingPhotos(db,indexed(db.execute("""
            SELECT id,queue_ticket_id,collector_id,storage_key,version FROM public.pending_photos
            WHERE queue_ticket_id=ANY(%s::uuid[]) ORDER BY id FOR UPDATE NOWAIT
        """,(list(tickets),))), tx.delivery)
        people={r["collector_id"] for r in slots.values() if r["collector_id"]}
        people.update(r["campus_user_id"] for r in bookings.values())
        who,codes=keys([backup] if backup else [])
        accounts=indexed(db.execute("""
            SELECT id,role,status,account_code,email FROM public.accounts
            WHERE id=ANY(%s::uuid[]) OR account_code=ANY(%s::text[]) OR (role='ADMIN' AND status='ACTIVE')
            ORDER BY id FOR SHARE NOWAIT
        """,(list(people)+[str(k) for k in who],codes)))
        self.accounts=MemoryRepo(accounts)
        collectors=[key for key,row in accounts.items() if row["role"]=="COLLECTOR"]
        profiles=indexed(db.execute("""
            SELECT account_id AS id,deposit_stake_pts,updated_at FROM public.staff_profiles
            WHERE account_id=ANY(%s::uuid[]) ORDER BY account_id FOR UPDATE NOWAIT
        """,(collectors,)))
        self.staff=Updates(db,profiles,"staff_profiles","deposit_stake_pts updated_at","account_id")
        # Eligibility includes overlapping slots on either side of a week boundary.
        if backup:
            target=next((k for k,r in accounts.items() if backup in (k,r["account_code"])),None)
            if target:
                other=indexed(db.execute("""
                    SELECT b.* FROM public.booth_slots b JOIN public.booth_slots s
                      ON b.starts_at<s.ends_at AND b.ends_at>s.starts_at
                    WHERE (s.id=ANY(%s::uuid[]) OR s.slot_code=ANY(%s::text[]))
                      AND b.collector_id=%s AND b.weekly_roster_id<>%s FOR SHARE OF b NOWAIT
                """,(*keys([slot_id]),target,week)))
                self.roster.rows.update(other)



def advance_postgres_week(connect, slot_id, *, delivery=None, publish=None):
    """Internal scheduler entry point, not an HTTP route. One slot identifies the week."""
    from app.services.admin.postgres_commands import CommandStore
    from app.services.admin.schedule import advance_week

    def tick(tx):
        scope=ScheduleScope(tx,slot_id,None)
        advance_week(scope,next(iter(scope.weeks.rows)))

    CommandStore(connect, delivery=delivery, publish=publish).run(tick,None)
