"""Materialize one authorized, read-only snapshot before doing external image I/O."""
from collections import defaultdict

from app.services.admin.errors import ApiError
from app.services.admin.postgres_reassignment import indexed
from app.services.admin.postgres_schedule import emergency_slots


class Rows:
    """Read-only rows. Build each foreign-key index at most once per response."""
    def __init__(self, rows):
        self.rows = rows
        self.indexes = {}

    def get(self, key):
        return self.rows.get(key)

    def matching(self, **filters):
        if not filters:
            return self.rows.items()
        columns = tuple(filters)
        if columns not in self.indexes:
            index = defaultdict(list)
            for key, row in self.rows.items():
                index[tuple(row.get(c) for c in columns)].append((key, row))
            self.indexes[columns] = index
        return self.indexes[columns].get(tuple(filters.values()), [])


class DashboardSnapshot:
    def __init__(self, db, actor):
        def rows(query, params=None):
            return Rows(indexed(db.execute(query, params)))

        self.instant = db.execute("SELECT public.app_now() AS instant").fetchone()["instant"]
        self.accounts = rows("""
            SELECT a.id, a.account_code, a.role, a.status, a.full_name, a.email, a.created_at,
                   u.email_confirmed_at IS NOT NULL AS verified
            FROM public.accounts a JOIN auth.users u ON u.id=a.id ORDER BY a.account_code
        """)
        self.staff = rows("""SELECT account_id AS id, deposit_stake_pts, ops_points_balance
                             FROM public.staff_profiles""")
        self.campus = rows("""SELECT account_id AS id, strike_count, strikes_expire_at,
                              eco_points_total, reward_points_balance FROM public.campus_user_profiles""")
        self.strikes = rows("""SELECT id,campus_user_id,priority_booking_id,queue_ticket_id,
                               issued_at,expired_at,reason FROM public.user_strikes""")
        self.notifications = rows("""
            SELECT id,recipient_account_id,notification_type,title,message,is_read,created_at,target_url,
                   to_jsonb(n)->>'category' AS category, to_jsonb(n)->>'ref_id' AS ref_id
            FROM public.notifications AS n WHERE recipient_account_id=%s ORDER BY created_at DESC,id
        """, (actor,))
        self.settings = db.execute("SELECT * FROM public.system_settings WHERE singleton_guard").fetchone()
        if not self.settings:
            raise ApiError(409, "Missing system settings.")
        directory = rows("""SELECT id,recycler_code,name,registration_contact_info,is_active
                            FROM public.authorized_recyclers""")
        self.recyclers = Rows({r["recycler_code"]: r for _,r in directory.matching()})
        self.weeks = rows("SELECT id,week_start_date,empty_slots_at_lock FROM public.weekly_rosters")
        self.roster = rows("""SELECT id,slot_code,weekly_roster_id,collector_id,starts_at,ends_at,
                              status,closed_reason FROM public.booth_slots""")
        self.emergency_ready = emergency_slots(db)
        self.drops = rows("""SELECT id,booth_slot_id,status,reason FROM public.slot_drop_requests
                             WHERE status='PENDING'""")
        self.bookings = rows("""SELECT id,booking_code,booth_slot_id,priority_ticket_code,
                                campus_user_id,status FROM public.priority_bookings ORDER BY booking_code""")
        self.declarations = rows("""SELECT id,declared_code,priority_booking_id,status,category,
                                    size_tier,model_description FROM public.declared_booking_items
                                    ORDER BY declared_code""")
        self.tickets = rows("""SELECT id,booth_slot_id,ticket_code,campus_user_id,priority_booking_id,
                               queue_type,entry_source,status,queue_position,skip_count,skip_lock_resumed_at,
                               skip_lock_accumulated_ms,is_direct_walk_in FROM public.queue_tickets""")
        self.rejections = rows("""SELECT id,rejection_code,queue_ticket_id,collector_id,donor_account_id,
                                  declared_item_id,rejected_at,rejection_reason,notes,photo_key
                                  FROM public.non_ewaste_rejections ORDER BY rejection_code""")
        self.handovers = rows("""SELECT id,handover_code,origin,assigned_tech_id,source_tech_id,
                                 collector_id,booth_slot_id,status,submitted_at,confirmed_at,reassignment_reason
                                 FROM public.handovers ORDER BY handover_code""")
        self.handover_items = rows("SELECT id,handover_id,ewaste_item_id FROM public.handover_items")
        # Match the full C06 sealed evidence exactly. Only Dashboard.build projects these rows to JSON.
        self.inventory = rows("SELECT * FROM public.ewaste_items ORDER BY item_code")
        self.repair_tracks = rows("SELECT * FROM public.item_repair_tracks ORDER BY id")
        self.materials = Rows({str(r["ewaste_item_id"]): r for r in
                               db.execute("SELECT * FROM public.item_material_breakdowns")})
        # Numeric suffix order keeps RB-1000 after RB-999 without renaming older rows.
        self.batches = rows("""SELECT * FROM public.recycling_batches
                               ORDER BY substring(batch_code FROM 4)::integer, batch_code""")
        self.receipts = rows("SELECT * FROM public.electronic_recycle_receipts")
        self.points = rows("""SELECT id,ewaste_item_id,eco_points_delta,reward_points_delta
                              FROM public.user_point_transactions WHERE ewaste_item_id IS NOT NULL""")
        self.ledger = rows("""SELECT id,staff_account_id,ewaste_item_id,booth_slot_id,debit_account,
                              credit_account,entry_type,amount,note,created_at
                              FROM public.staff_ops_ledger_entries ORDER BY created_at,id""")
        self.payouts = rows("""SELECT id,payout_code,staff_account_id,points_redeemed,status,paid_at
                               FROM public.staff_payouts ORDER BY payout_code""")
        self.rewards = rows("""SELECT id,reward_code,name,version,stock_quantity,points_cost,category,
                               valid_days,is_active FROM public.reward_catalog_items ORDER BY reward_code""")
        self.vouchers = rows("""SELECT id,voucher_code,reward_name_snapshot,reward_category_snapshot,
                                points_spent_snapshot,status,redeemed_at,expires_at,campus_user_id,reward_item_id
                                FROM public.voucher_redemptions ORDER BY voucher_code""")
        self.audit = [row for _,row in rows("""
            SELECT id,log_code,created_at,actor_account_id,event_type,target_entity_type,target_entity_id,
                   target_record_code,reason,before_data,after_data FROM public.audit_logs
        """).matching()]
