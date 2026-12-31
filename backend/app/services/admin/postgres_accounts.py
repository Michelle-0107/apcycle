"""PostgreSQL locks and write-through repositories for Admin account actions."""
from app.services.admin.errors import ApiError
from app.services.admin.moderation import LIVE
from app.services.admin.postgres_reassignment import indexed, keys, Notifications
from app.services.admin.postgres_schedule import Updates, PendingPhotos, Penalties
from app.services.admin.storage import MemoryRepo


class Attempts:
    def __init__(self, tx, actor):
        self.tx = tx
        row = tx.db.execute("""
            SELECT passkey_failed_attempts, passkey_locked_until FROM public.staff_profiles
            WHERE account_id=%s FOR UPDATE
        """, (actor,)).fetchone()
        if not row:
            raise ApiError(403, "Missing Admin profile.")
        self.state = (row["passkey_failed_attempts"], row["passkey_locked_until"])

    def get(self, actor, default):
        return self.state

    def pop(self, actor, default):
        if self.state != (0, None):
            self.write(actor, (0, None))

    def write(self, actor, state):
        self.tx.db.execute("""
            UPDATE public.staff_profiles SET passkey_failed_attempts=%s,
                passkey_locked_until=%s, updated_at=%s WHERE account_id=%s
        """, (*state, self.tx.instant, actor))


class InvitationQueue:
    def queue_invitation(self, key, message_id, expiry):
        self.enqueue(message_id, "mail", dict(template="STAFF_INVITE", account_id=key,
                     expires_at=expiry.isoformat()))



class AccountScope(InvitationQueue):
    def __init__(self, tx, body):
        db = self.db = tx.db
        self.instant = tx.instant
        self.record = tx.record
        self.enqueue = tx.enqueue
        self.attempts = getattr(tx, "attempts", None)
        self.notifications = Notifications(db)
        accounts = indexed(db.execute("""
            SELECT id, account_code, email, role, status FROM public.accounts
            WHERE id=ANY(%s::uuid[]) OR account_code=ANY(%s::text[]) FOR UPDATE NOWAIT
        """, keys([body.id])))
        if not accounts:
            raise ApiError(400, "Unknown account.")
        key, target = next(iter(accounts.items()))
        role = target["role"]
        if body.action == "RESEND_INVITE" and target["status"] == "INVITED":
            # Auth can commit before the public transaction. Keep the original
            # binding usable for a retry instead of silently superseding it.
            if db.execute("""SELECT 1 FROM auth.users
                              WHERE id=%s AND email_confirmed_at IS NOT NULL""",(key,)).fetchone():
                raise ApiError(409, "Activation already started. Retry the original invitation.")
        if body.action == "DEACTIVATE" and role in ("ADMIN", "TECHNICIAN"):
            # Pin one alternative through commit, including concurrent last-tech checks.
            accounts.update(indexed(db.execute("""
                SELECT id,role,status,account_code FROM public.accounts
                WHERE role=%s AND status='ACTIVE' AND id<>%s ORDER BY id LIMIT 1 FOR SHARE NOWAIT
            """, (role, key))))
        self.accounts = Updates(db, accounts, "accounts", "status updated_at")
        if body.action in ("BAN", "UNSUSPEND"):
            campus = indexed(db.execute("""
                SELECT account_id AS id, strike_count, strikes_expire_at, banned_at,
                       banned_by_admin_id, ban_reason FROM public.campus_user_profiles
                WHERE account_id=%s FOR UPDATE NOWAIT
            """, (key,)))
            self.campus = Updates(db, campus, "campus_user_profiles",
                "strikes_expire_at banned_at banned_by_admin_id ban_reason updated_at", "account_id")
            if body.action == "BAN":
                self.visits(key, tx.delivery)
            return

        staff = indexed(db.execute("""
            SELECT account_id AS id, deposit_stake_pts, deactivated_at, invite_sent_at,
                   invite_expires_at FROM public.staff_profiles WHERE account_id=%s FOR UPDATE NOWAIT
        """, (key,)))
        self.staff = Updates(db, staff, "staff_profiles",
            "deposit_stake_pts deactivated_at invite_sent_at invite_expires_at updated_at", "account_id")
        self.ledger = Penalties(db)
        if body.action == "DEACTIVATE" and role in ("COLLECTOR", "TECHNICIAN"):
            self.duties(key)

    def duties(self, key):
        def rows(statement):
            return MemoryRepo(indexed(self.db.execute(statement, {"id": key})))

        self.roster = rows("""SELECT id,collector_id,status FROM public.booth_slots
            WHERE collector_id=%(id)s AND status IN ('OPEN','PAUSED','CLAIMED','PENDING_DROP','CONFIRMED')""")
        self.inventory = rows("""SELECT id,collected_by_collector_id,owner_tech_id,status
            FROM public.ewaste_items WHERE (collected_by_collector_id=%(id)s AND status='RECEIVED')
            OR (owner_tech_id=%(id)s AND status IN ('INSPECTING','UNDER_REPAIR','AWAITING_BATCH','HANDOVER_SUBMITTED'))""")
        self.handovers = rows("""SELECT id,collector_id,assigned_tech_id,origin,status
            FROM public.handovers WHERE (collector_id=%(id)s OR assigned_tech_id=%(id)s) AND status='AWAITING'""")
        self.batches = rows("""SELECT id,tech_id,status FROM public.recycling_batches
            WHERE tech_id=%(id)s AND status='PENDING_ADMIN'""")

    def visits(self, key, delivery):
        db = self.db
        bookings = indexed(db.execute("""
            SELECT id,campus_user_id,status,booking_code FROM public.priority_bookings
            WHERE campus_user_id=%s AND status='CONFIRMED' ORDER BY id FOR UPDATE NOWAIT
        """, (key,)))
        self.bookings = Updates(db, bookings, "priority_bookings",
                                "status cancelled_at cancellation_type updated_at")
        tickets = indexed(db.execute("""
            SELECT id,campus_user_id,status,version FROM public.queue_tickets
            WHERE campus_user_id=%s AND status::text=ANY(%s::text[]) ORDER BY id FOR UPDATE NOWAIT
        """, (key, sorted(LIVE))))
        self.tickets = Updates(db, tickets, "queue_tickets",
            "status skip_lock_resumed_at skip_lock_accumulated_ms updated_at version")
        self.pending_photos = PendingPhotos(db, indexed(db.execute("""
            SELECT id,queue_ticket_id,collector_id,storage_key,version FROM public.pending_photos
            WHERE queue_ticket_id=ANY(%s::uuid[]) ORDER BY id FOR UPDATE NOWAIT
        """, (list(tickets),))), delivery)
