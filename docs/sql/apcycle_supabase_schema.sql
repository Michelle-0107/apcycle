-- ============================================================================
-- APCycle v3 — Complete Supabase PostgreSQL Schema Migration (v2 · 31 Tables)
-- Project: Asia Pacific University (APU) Campus E-Waste Recycling System
-- Stack:   Next.js / React + Supabase (PostgreSQL 15+ & Realtime) + Cloudflare R2
-- Timezone Standard: Malaysia Time (MYT / UTC+8) — TIMESTAMPTZ everywhere
-- Totals:  31 tables across 5 modules | 31 ENUMs | 14 code sequences
--
-- Aligned with:
--   - APCycle_v3_Final_Workflow_and_Requirements.md
--   - Teammate API Contract Alignment Review (Admin transfer handovers,
--     report_exports, virtual_clock_state + app_now(), guest_sessions,
--     optimistic locking versions, idempotency_key, queue entry_source,
--     batch item_snapshots, lowercase email guard; static frontend guides).
--
-- How to run:
--   Paste into Supabase Dashboard -> SQL Editor -> Run (runs cleanly in one pass).
--   Prerequisite: Supabase Auth's built-in `auth.users` schema already exists.
-- ============================================================================

BEGIN;

-- ============================================================================
-- 1. EXTENSIONS & CUSTOM ENUM TYPES (31 ENUMS)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TYPE public.account_role AS ENUM (
  'CAMPUS_USER',
  'COLLECTOR',
  'TECHNICIAN',
  'ADMIN'
);

CREATE TYPE public.account_status AS ENUM (
  'ACTIVE',
  'SUSPENDED',
  'BANNED',
  'INVITED',
  'DEACTIVATED'
);

CREATE TYPE public.strike_reason AS ENUM (
  'BOOKING_NO_SHOW',
  'NORMAL_QUEUE_NO_SHOW',
  'LATE_CANCELLATION'
);

CREATE TYPE public.booth_slot_status AS ENUM (
  'UNCLAIMED',
  'CLAIMED',
  'PENDING_DROP',
  'CONFIRMED',
  'OPEN',
  'PAUSED',
  'COMPLETED',
  'TEMPORARILY_CLOSED'
);

CREATE TYPE public.drop_request_status AS ENUM (
  'PENDING',
  'APPROVED_REASSIGNED',
  'APPROVED_RELEASED',
  'REJECTED',
  'EXPIRED'
);

CREATE TYPE public.booking_status AS ENUM (
  'CONFIRMED',
  'COMPLETED',
  'CANCELLED',
  'NO_SHOW'
);

CREATE TYPE public.booking_cancellation_type AS ENUM (
  'FREE_USER_CANCEL',
  'LATE_USER_CANCEL',
  'BOOTH_CLOSURE',
  'ACCOUNT_MODERATION'
);

CREATE TYPE public.ewaste_category AS ENUM (
  'LAPTOP',
  'PHONE_TABLET',
  'BATTERY_POWERBANK',
  'CHARGER_CABLE',
  'AUDIO_ACCESSORY',
  'PERIPHERAL',
  'MONITOR',
  'DESKTOP',
  'EWASTE_METAL'
);

CREATE TYPE public.item_size_tier AS ENUM (
  'SMALL',
  'MEDIUM',
  'LARGE'
);

CREATE TYPE public.declared_item_status AS ENUM (
  'PENDING',
  'ACCEPTED',
  'REJECTED',
  'MISSING'
);

CREATE TYPE public.queue_ticket_type AS ENUM (
  'PRIORITY',
  'NORMAL_REGISTERED',
  'NORMAL_GUEST'
);

CREATE TYPE public.queue_entry_source AS ENUM (
  'UNKNOWN',
  'PRE_BOOKED',
  'QR_WALK_IN',
  'DIRECT_WALK_IN',
  'MISSED_BOOKING_OPT_IN'
);

CREATE TYPE public.queue_ticket_status AS ENUM (
  'WAITING',
  'CALLED',
  'SKIPPED',
  'SERVING',
  'COMPLETED',
  'NO_SHOW',
  'EVICTED',
  'LEFT'
);

CREATE TYPE public.ewaste_item_status AS ENUM (
  'RECEIVED',
  'HANDOVER_SUBMITTED',
  'INSPECTING',
  'UNDER_REPAIR',
  'REUSED',
  'AWAITING_BATCH',
  'RECYCLED'
);

CREATE TYPE public.data_wipe_status AS ENUM (
  'PENDING',
  'DATA_WIPED',
  'STORAGE_REMOVED',
  'NO_STORAGE',
  'EXEMPT'
);

CREATE TYPE public.item_disposition AS ENUM (
  'DIRECT_REUSE',
  'REPAIRED_TO_REUSE',
  'DIRECT_RECYCLE',
  'BER_RECYCLE'
);

CREATE TYPE public.repair_track_type AS ENUM (
  'SOFTWARE',
  'HARDWARE'
);

CREATE TYPE public.repair_track_status AS ENUM (
  'ACTIVE',
  'COMPLETED'
);

CREATE TYPE public.rejection_reason_type AS ENUM (
  'HOUSEHOLD_PLASTIC_PACKAGING',
  'CARDBOARD_PAPER_BOX',
  'GENERAL_HOUSEHOLD_TRASH',
  'NON_ELECTRONIC_GLASS_METAL',
  'LIQUID_CHEMICAL_CONTAINER',
  'OTHER_NON_EWASTE'
);

CREATE TYPE public.handover_origin AS ENUM (
  'COLLECTOR',
  'ADMIN_REASSIGN'
);

CREATE TYPE public.handover_status AS ENUM (
  'AWAITING',
  'CONFIRMED',
  'CANCELLED'
);

CREATE TYPE public.batch_status AS ENUM (
  'PENDING_ADMIN',
  'CONFIRMED'
);

CREATE TYPE public.user_point_tx_type AS ENUM (
  'ECO_POINTS_AWARDED',
  'REWARD_REDEEMED'
);

CREATE TYPE public.ops_ledger_account AS ENUM (
  'SYSTEM_OPS_POOL',
  'STAFF_OPS_POINTS',
  'PAYOUT_DISBURSED',
  'COLLECTOR_DEPOSIT_STAKE'
);

CREATE TYPE public.ops_ledger_entry_type AS ENUM (
  'INITIAL_STAKE',
  'SHIFT_REWARD',
  'STAKE_TOP_UP',
  'NO_SHOW_PENALTY',
  'STAKE_ADMIN_RESET',
  'WEEKLY_MISS_PENALTY',
  'TECH_DISPOSITION_REWARD',
  'CASH_PAYOUT'
);

CREATE TYPE public.payout_status AS ENUM (
  'PAID'
);

CREATE TYPE public.reward_category AS ENUM (
  'CAFETERIA_VOUCHER',
  'BOOKSHOP_VOUCHER',
  'WORKSHOP_PASS',
  'DIGITAL_VOUCHER'
);

CREATE TYPE public.voucher_status AS ENUM (
  'ACTIVE',
  'EXPIRED'
);

CREATE TYPE public.audit_actor_role AS ENUM (
  'CAMPUS_USER',
  'COLLECTOR',
  'TECHNICIAN',
  'ADMIN',
  'SYSTEM'
);

CREATE TYPE public.notification_category AS ENUM (
  'OPERATIONS',
  'SCHEDULE_COMPLIANCE',
  'ACCOUNTS_REWARDS'
);

CREATE TYPE public.report_export_period AS ENUM (
  'MONTHLY',
  'YEARLY',
  'CUSTOM',
  'ALL_TIME'
);

-- ============================================================================
-- 2. SEQUENCES FOR AUTO-GENERATED HUMAN-READABLE CODES (14 SEQUENCES)
-- ============================================================================

CREATE SEQUENCE public.seq_account_code START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE public.seq_booth_slot_code START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE public.seq_priority_booking_code START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE public.seq_declared_item_code START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE public.seq_ewaste_item_code START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE public.seq_rejection_code START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE public.seq_handover_code START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE public.seq_recycler_code START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE public.seq_batch_code START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE public.seq_reward_code START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE public.seq_voucher_code START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE public.seq_payout_code START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE public.seq_audit_log_code START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE public.seq_report_export_code START WITH 1 INCREMENT BY 1;

-- ============================================================================
-- 3. TABLES (31 TABLES IN TOPOLOGICAL DEPENDENCY ORDER)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- MODULE 1: ACCOUNTS (Tables 1-3; user_strikes created after queue_tickets)
-- ----------------------------------------------------------------------------

CREATE TABLE public.accounts (
  id           UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE RESTRICT,
  account_code VARCHAR(16) NOT NULL UNIQUE
               DEFAULT ('ACC-' || EXTRACT(YEAR FROM (now() AT TIME ZONE 'Asia/Kuala_Lumpur'))::INT::TEXT || '-' || LPAD(nextval('public.seq_account_code')::TEXT, 6, '0')),
  role         public.account_role NOT NULL,
  full_name    VARCHAR(120) NOT NULL CHECK (char_length(trim(full_name)) > 0),
  email        VARCHAR(255) NOT NULL UNIQUE,
  status       public.account_status NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT chk_accounts_code_format
    CHECK (account_code ~ '^ACC-[0-9]{4}-[0-9]{6,}$'),
  CONSTRAINT chk_accounts_email_lowercase
    CHECK (email = lower(email)),
  CONSTRAINT chk_accounts_email_by_role
    CHECK (
      (role = 'CAMPUS_USER' AND email ~* '^[^@\s]+@(mail\.)?apu\.edu\.my$')
      OR
      (role <> 'CAMPUS_USER' AND email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$')
    ),
  CONSTRAINT chk_accounts_status_by_role
    CHECK (
      (role = 'CAMPUS_USER' AND status IN ('ACTIVE', 'SUSPENDED', 'BANNED'))
      OR
      (role <> 'CAMPUS_USER' AND status IN ('INVITED', 'ACTIVE', 'DEACTIVATED'))
    )
);

CREATE TABLE public.staff_profiles (
  account_id              UUID PRIMARY KEY REFERENCES public.accounts(id) ON DELETE RESTRICT,
  invited_by_admin_id     UUID NULL REFERENCES public.staff_profiles(account_id) ON DELETE RESTRICT,
  invite_sent_at          TIMESTAMPTZ NULL,
  invite_expires_at       TIMESTAMPTZ NULL,
  activated_at            TIMESTAMPTZ NULL,
  deactivated_at          TIMESTAMPTZ NULL,
  ops_points_balance      NUMERIC(10,2) NULL CHECK (ops_points_balance IS NULL OR ops_points_balance >= 0),
  deposit_stake_pts       SMALLINT NULL CHECK (deposit_stake_pts IS NULL OR deposit_stake_pts BETWEEN 0 AND 75),
  passkey_hash            TEXT NULL,
  passkey_failed_attempts SMALLINT NOT NULL DEFAULT 0 CHECK (passkey_failed_attempts BETWEEN 0 AND 5),
  passkey_locked_until    TIMESTAMPTZ NULL,
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT chk_staff_invite_expiry
    CHECK (invite_expires_at IS NULL OR invite_sent_at IS NULL OR invite_expires_at > invite_sent_at)
);

CREATE TABLE public.campus_user_profiles (
  account_id            UUID PRIMARY KEY REFERENCES public.accounts(id) ON DELETE RESTRICT,
  strike_count          SMALLINT NOT NULL DEFAULT 0 CHECK (strike_count BETWEEN 0 AND 5),
  strikes_expire_at     TIMESTAMPTZ NULL,
  eco_points_total      INTEGER NOT NULL DEFAULT 0 CHECK (eco_points_total >= 0),
  reward_points_balance INTEGER NOT NULL DEFAULT 0 CHECK (reward_points_balance >= 0),
  walkin_cooldown_until TIMESTAMPTZ NULL,
  banned_at             TIMESTAMPTZ NULL,
  ban_reason            TEXT NULL,
  banned_by_admin_id    UUID NULL REFERENCES public.staff_profiles(account_id) ON DELETE RESTRICT,
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT chk_campus_user_ban_consistency
    CHECK (
      (banned_at IS NULL AND banned_by_admin_id IS NULL)
      OR (banned_at IS NOT NULL)
    )
);

-- Singleton Virtual Clock (created early so public.app_now() is available to functions/defaults)
CREATE TABLE public.virtual_clock_state (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  singleton_guard     BOOLEAN NOT NULL UNIQUE DEFAULT true CHECK (singleton_guard = true),
  offset_ms           BIGINT NOT NULL DEFAULT 0 CHECK (offset_ms >= 0),
  is_virtual          BOOLEAN NOT NULL DEFAULT false,
  updated_by_admin_id UUID NULL REFERENCES public.staff_profiles(account_id) ON DELETE RESTRICT,
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT chk_virtual_clock_reset_consistency
    CHECK (is_virtual = true OR offset_ms = 0)
);

CREATE OR REPLACE FUNCTION public.app_now()
RETURNS TIMESTAMPTZ
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT now() + (
    COALESCE((SELECT offset_ms FROM public.virtual_clock_state WHERE singleton_guard = true), 0)
    * INTERVAL '1 millisecond'
  );
$$;

GRANT EXECUTE ON FUNCTION public.app_now() TO anon, authenticated;

-- Sync account_code year default with authoritative virtual clock
ALTER TABLE public.accounts
  ALTER COLUMN account_code
  SET DEFAULT ('ACC-' || EXTRACT(YEAR FROM (public.app_now() AT TIME ZONE 'Asia/Kuala_Lumpur'))::INT::TEXT || '-' || LPAD(nextval('public.seq_account_code')::TEXT, 6, '0'));

-- ----------------------------------------------------------------------------
-- MODULE 2: BOOKING / QUEUE (Tables 5-11) + user_strikes (Table 12)
-- ----------------------------------------------------------------------------

CREATE TABLE public.weekly_rosters (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  week_start_date         DATE NOT NULL UNIQUE CHECK (EXTRACT(ISODOW FROM week_start_date) = 1),
  empty_slots_at_lock     SMALLINT NULL CHECK (empty_slots_at_lock IS NULL OR empty_slots_at_lock BETWEEN 0 AND 6),
  locked_at               TIMESTAMPTZ NULL,
  attendance_evaluated_at TIMESTAMPTZ NULL,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.booth_slots (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slot_code               VARCHAR(10) NOT NULL UNIQUE
                          DEFAULT ('SLT-' || LPAD(nextval('public.seq_booth_slot_code')::TEXT, 4, '0')),
  weekly_roster_id        UUID NOT NULL REFERENCES public.weekly_rosters(id) ON DELETE RESTRICT,
  collector_id            UUID NULL REFERENCES public.staff_profiles(account_id) ON DELETE RESTRICT,
  starts_at               TIMESTAMPTZ NOT NULL UNIQUE,
  ends_at                 TIMESTAMPTZ NOT NULL,
  status                  public.booth_slot_status NOT NULL DEFAULT 'UNCLAIMED',
  confirmed_opening_at    TIMESTAMPTZ NULL,
  opened_at               TIMESTAMPTZ NULL,
  paused_at               TIMESTAMPTZ NULL,
  completed_at            TIMESTAMPTZ NULL,
  closed_reason           TEXT NULL,
  active_checkin_code     CHAR(4) NULL,
  checkin_code_expires_at TIMESTAMPTZ NULL,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT chk_booth_slot_code_format CHECK (slot_code ~ '^SLT-[0-9]{4,}$'),
  CONSTRAINT chk_booth_slot_duration    CHECK (ends_at = starts_at + INTERVAL '2 hours'),
  CONSTRAINT chk_booth_slot_collector_status
    CHECK (
      (status = 'UNCLAIMED' AND collector_id IS NULL)
      OR (status IN ('CLAIMED', 'PENDING_DROP', 'CONFIRMED', 'OPEN', 'PAUSED', 'COMPLETED') AND collector_id IS NOT NULL)
      OR (status = 'TEMPORARILY_CLOSED')
    ),
  CONSTRAINT chk_booth_slot_paused
    CHECK ((status = 'PAUSED') = (paused_at IS NOT NULL)),
  CONSTRAINT chk_booth_slot_completed
    CHECK ((status = 'COMPLETED') = (completed_at IS NOT NULL))
);

CREATE TABLE public.slot_drop_requests (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booth_slot_id           UUID NOT NULL REFERENCES public.booth_slots(id) ON DELETE RESTRICT,
  requester_collector_id  UUID NOT NULL REFERENCES public.staff_profiles(account_id) ON DELETE RESTRICT,
  reason                  TEXT NOT NULL CHECK (char_length(trim(reason)) > 0),
  status                  public.drop_request_status NOT NULL DEFAULT 'PENDING',
  reviewed_by_admin_id    UUID NULL REFERENCES public.staff_profiles(account_id) ON DELETE RESTRICT,
  reassigned_collector_id UUID NULL REFERENCES public.staff_profiles(account_id) ON DELETE RESTRICT,
  decision_reason         TEXT NULL,
  requested_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  reviewed_at             TIMESTAMPTZ NULL,

  CONSTRAINT chk_drop_reassigned_collector
    CHECK ((status = 'APPROVED_REASSIGNED') = (reassigned_collector_id IS NOT NULL)),
  CONSTRAINT chk_drop_diff_collector
    CHECK (reassigned_collector_id IS DISTINCT FROM requester_collector_id),
  CONSTRAINT chk_drop_review_audit
    CHECK (
      (status = 'PENDING' AND reviewed_by_admin_id IS NULL AND reviewed_at IS NULL)
      OR (status = 'EXPIRED' AND reviewed_by_admin_id IS NULL AND reviewed_at IS NOT NULL)
      OR (status IN ('APPROVED_REASSIGNED', 'APPROVED_RELEASED', 'REJECTED') AND reviewed_by_admin_id IS NOT NULL AND reviewed_at IS NOT NULL)
    ),
  CONSTRAINT chk_drop_reject_reason
    CHECK (status <> 'REJECTED' OR (decision_reason IS NOT NULL AND char_length(trim(decision_reason)) > 0))
);

CREATE TABLE public.priority_bookings (
  id                             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_code                   VARCHAR(14) NOT NULL UNIQUE
                                 DEFAULT ('BKG-' || EXTRACT(YEAR FROM (public.app_now() AT TIME ZONE 'Asia/Kuala_Lumpur'))::INT::TEXT || '-' || LPAD(nextval('public.seq_priority_booking_code')::TEXT, 3, '0')),
  campus_user_id                 UUID NOT NULL REFERENCES public.campus_user_profiles(account_id) ON DELETE RESTRICT,
  booth_slot_id                  UUID NOT NULL REFERENCES public.booth_slots(id) ON DELETE RESTRICT,
  priority_ticket_code           CHAR(4) NOT NULL CHECK (priority_ticket_code IN ('B001', 'B002', 'B003', 'B004', 'B005')),
  status                         public.booking_status NOT NULL DEFAULT 'CONFIRMED',
  ownership_transfer_accepted_at TIMESTAMPTZ NOT NULL,
  booked_at                      TIMESTAMPTZ NOT NULL DEFAULT now(),
  cancelled_at                   TIMESTAMPTZ NULL,
  cancellation_type              public.booking_cancellation_type NULL,
  created_at                     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at                     TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT chk_booking_code_format CHECK (booking_code ~ '^BKG-[0-9]{4}-[0-9]{3,}$'),
  CONSTRAINT chk_booking_cancellation
    CHECK ((status = 'CANCELLED') = (cancelled_at IS NOT NULL AND cancellation_type IS NOT NULL))
);

CREATE TABLE public.declared_booking_items (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  declared_code       VARCHAR(10) NOT NULL UNIQUE
                      DEFAULT ('DEC-' || LPAD(nextval('public.seq_declared_item_code')::TEXT, 3, '0')),
  priority_booking_id UUID NOT NULL REFERENCES public.priority_bookings(id) ON DELETE CASCADE,
  category            public.ewaste_category NOT NULL,
  size_tier           public.item_size_tier NOT NULL,
  model_description   TEXT NOT NULL CHECK (char_length(trim(model_description)) > 0),
  status              public.declared_item_status NOT NULL DEFAULT 'PENDING',
  resolved_at         TIMESTAMPTZ NULL,
  version             INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT chk_declared_code_format CHECK (declared_code ~ '^DEC-[0-9]{3,}$'),
  CONSTRAINT chk_declared_resolved    CHECK ((status = 'PENDING') = (resolved_at IS NULL))
);

CREATE TABLE public.guest_sessions (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cooldown_until TIMESTAMPTZ NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.queue_tickets (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booth_slot_id            UUID NOT NULL REFERENCES public.booth_slots(id) ON DELETE RESTRICT,
  ticket_code              VARCHAR(8) NOT NULL CHECK (ticket_code ~ '^(B00[1-5]|Q[0-9]{3,})$'),
  queue_type               public.queue_ticket_type NOT NULL,
  entry_source             public.queue_entry_source NOT NULL DEFAULT 'UNKNOWN',
  is_direct_walk_in        BOOLEAN GENERATED ALWAYS AS (entry_source = 'DIRECT_WALK_IN') STORED,
  priority_booking_id      UUID NULL UNIQUE REFERENCES public.priority_bookings(id) ON DELETE RESTRICT,
  campus_user_id           UUID NULL REFERENCES public.campus_user_profiles(account_id) ON DELETE RESTRICT,
  guest_session_id         UUID NULL REFERENCES public.guest_sessions(id) ON DELETE RESTRICT,
  status                   public.queue_ticket_status NOT NULL DEFAULT 'WAITING',
  queue_position           NUMERIC(10,4) NOT NULL,
  skip_count               SMALLINT NOT NULL DEFAULT 0,
  called_at                TIMESTAMPTZ NULL,
  skip_lock_accumulated_ms INTEGER NOT NULL DEFAULT 0 CHECK (skip_lock_accumulated_ms >= 0),
  skip_lock_resumed_at     TIMESTAMPTZ NULL,
  serving_started_at       TIMESTAMPTZ NULL,
  completed_at             TIMESTAMPTZ NULL,
  version                  INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT uq_queue_ticket_code_per_slot UNIQUE (booth_slot_id, ticket_code),
  CONSTRAINT chk_queue_ticket_by_type
    CHECK (
      (
        queue_type = 'PRIORITY'
        AND entry_source = 'PRE_BOOKED'
        AND priority_booking_id IS NOT NULL
        AND campus_user_id IS NOT NULL
        AND guest_session_id IS NULL
        AND ticket_code ~ '^B00[1-5]$'
        AND skip_count BETWEEN 0 AND 3
      )
      OR (
        queue_type = 'NORMAL_REGISTERED'
        AND entry_source IN ('QR_WALK_IN', 'DIRECT_WALK_IN', 'MISSED_BOOKING_OPT_IN', 'UNKNOWN')
        AND priority_booking_id IS NULL
        AND campus_user_id IS NOT NULL
        AND guest_session_id IS NULL
        AND ticket_code ~ '^Q[0-9]{3,}$'
        AND skip_count BETWEEN 0 AND 2
      )
      OR (
        queue_type = 'NORMAL_GUEST'
        AND entry_source IN ('QR_WALK_IN', 'DIRECT_WALK_IN', 'UNKNOWN')
        AND priority_booking_id IS NULL
        AND campus_user_id IS NULL
        AND (entry_source = 'DIRECT_WALK_IN' OR guest_session_id IS NOT NULL)
        AND ticket_code ~ '^Q[0-9]{3,}$'
        AND skip_count BETWEEN 0 AND 1
      )
    )
);

CREATE TABLE public.user_strikes (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campus_user_id      UUID NOT NULL REFERENCES public.campus_user_profiles(account_id) ON DELETE RESTRICT,
  reason              public.strike_reason NOT NULL,
  priority_booking_id UUID NULL UNIQUE REFERENCES public.priority_bookings(id) ON DELETE RESTRICT,
  queue_ticket_id     UUID NULL UNIQUE REFERENCES public.queue_tickets(id) ON DELETE RESTRICT,
  issued_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  expired_at          TIMESTAMPTZ NULL,

  CONSTRAINT chk_strike_source  CHECK (priority_booking_id IS NOT NULL OR queue_ticket_id IS NOT NULL),
  CONSTRAINT chk_strike_expired CHECK (expired_at IS NULL OR expired_at >= issued_at)
);

-- ----------------------------------------------------------------------------
-- MODULE 3: ITEMS / HANDOVER / BATCH (Tables 13-22)
-- ----------------------------------------------------------------------------

CREATE TABLE public.pending_photos (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  collector_id    UUID NOT NULL UNIQUE REFERENCES public.staff_profiles(account_id) ON DELETE CASCADE,
  queue_ticket_id UUID NOT NULL UNIQUE REFERENCES public.queue_tickets(id) ON DELETE CASCADE,
  storage_key     TEXT NOT NULL CHECK (char_length(trim(storage_key)) > 0),
  mime_type       VARCHAR(20) NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
  file_size_bytes INTEGER NOT NULL CHECK (file_size_bytes BETWEEN 1 AND 512000),
  version         INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at      TIMESTAMPTZ NOT NULL DEFAULT (now() + INTERVAL '24 hours'),

  CONSTRAINT chk_pending_photo_expiry CHECK (expires_at > created_at)
);

CREATE TABLE public.authorized_recyclers (
  id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recycler_code             VARCHAR(10) NOT NULL UNIQUE
                            DEFAULT ('REC-' || LPAD(nextval('public.seq_recycler_code')::TEXT, 3, '0')),
  name                      VARCHAR(150) NOT NULL CHECK (char_length(trim(name)) > 0),
  registration_contact_info TEXT NOT NULL CHECK (char_length(trim(registration_contact_info)) > 0),
  is_active                 BOOLEAN NOT NULL DEFAULT true,
  created_at                TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at                TIMESTAMPTZ NOT NULL DEFAULT now(),
  deactivated_at            TIMESTAMPTZ NULL,

  CONSTRAINT chk_recycler_code_format CHECK (recycler_code ~ '^REC-[0-9]{3,}$'),
  CONSTRAINT chk_recycler_soft_delete CHECK ((is_active = false) = (deactivated_at IS NOT NULL))
);

CREATE TABLE public.recycling_batches (
  id                           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_code                   VARCHAR(10) NOT NULL UNIQUE
                               DEFAULT ('RB-' || LPAD(nextval('public.seq_batch_code')::TEXT, 3, '0')),
  tech_id                      UUID NOT NULL REFERENCES public.staff_profiles(account_id) ON DELETE RESTRICT,
  recycler_id                  UUID NOT NULL REFERENCES public.authorized_recyclers(id) ON DELETE RESTRICT,
  handover_photo_key           TEXT NOT NULL CHECK (char_length(trim(handover_photo_key)) > 0),
  item_snapshots               JSONB NOT NULL,
  status                       public.batch_status NOT NULL DEFAULT 'PENDING_ADMIN',
  irreversibility_confirmed_at TIMESTAMPTZ NOT NULL,
  submitted_at                 TIMESTAMPTZ NOT NULL DEFAULT now(),
  confirmed_by_admin_id        UUID NULL REFERENCES public.staff_profiles(account_id) ON DELETE RESTRICT,
  confirmed_at                 TIMESTAMPTZ NULL,
  version                      INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),

  CONSTRAINT chk_batch_code_format    CHECK (batch_code ~ '^RB-[0-9]{3,}$'),
  CONSTRAINT chk_batch_item_snapshots CHECK (jsonb_typeof(item_snapshots) = 'array' AND jsonb_array_length(item_snapshots) >= 1),
  CONSTRAINT chk_batch_maker_checker  CHECK (confirmed_by_admin_id IS DISTINCT FROM tech_id),
  CONSTRAINT chk_batch_confirmed
    CHECK ((status = 'CONFIRMED') = (confirmed_by_admin_id IS NOT NULL AND confirmed_at IS NOT NULL))
);

CREATE TABLE public.electronic_recycle_receipts (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_code           VARCHAR(16) NOT NULL UNIQUE CHECK (receipt_code ~ '^RCP-RB-[0-9]{3,}$'),
  batch_id               UUID NOT NULL UNIQUE REFERENCES public.recycling_batches(id) ON DELETE RESTRICT,
  recycler_code_snapshot VARCHAR(10) NOT NULL,
  recycler_name_snapshot VARCHAR(150) NOT NULL,
  item_count_snapshot    INTEGER NOT NULL CHECK (item_count_snapshot > 0),
  total_metals_kg        NUMERIC(10,2) NOT NULL CHECK (total_metals_kg >= 0),
  total_plastics_kg      NUMERIC(10,2) NOT NULL CHECK (total_plastics_kg >= 0),
  total_pcb_kg           NUMERIC(10,2) NOT NULL CHECK (total_pcb_kg >= 0),
  total_batteries_kg     NUMERIC(10,2) NOT NULL CHECK (total_batteries_kg >= 0),
  total_other_kg         NUMERIC(10,2) NOT NULL CHECK (total_other_kg >= 0),
  total_weight_kg        NUMERIC(10,2) NOT NULL CHECK (total_weight_kg > 0),
  status_stamp           public.batch_status NOT NULL DEFAULT 'PENDING_ADMIN',
  generated_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  confirmed_at           TIMESTAMPTZ NULL,

  CONSTRAINT chk_receipt_weight_sum
    CHECK (total_weight_kg = total_metals_kg + total_plastics_kg + total_pcb_kg + total_batteries_kg + total_other_kg),
  CONSTRAINT chk_receipt_confirmed
    CHECK ((status_stamp = 'CONFIRMED') = (confirmed_at IS NOT NULL))
);

CREATE TABLE public.ewaste_items (
  id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_code                 VARCHAR(12) NOT NULL UNIQUE
                            DEFAULT ('APC-' || LPAD(nextval('public.seq_ewaste_item_code')::TEXT, 6, '0')),
  booth_slot_id             UUID NOT NULL REFERENCES public.booth_slots(id) ON DELETE RESTRICT,
  queue_ticket_id           UUID NOT NULL REFERENCES public.queue_tickets(id) ON DELETE RESTRICT,
  declared_item_id          UUID NULL UNIQUE REFERENCES public.declared_booking_items(id) ON DELETE RESTRICT,
  donor_account_id          UUID NULL REFERENCES public.campus_user_profiles(account_id) ON DELETE RESTRICT,
  collected_by_collector_id UUID NOT NULL REFERENCES public.staff_profiles(account_id) ON DELETE RESTRICT,
  owner_tech_id             UUID NULL REFERENCES public.staff_profiles(account_id) ON DELETE RESTRICT,
  disposed_by_tech_id       UUID NULL REFERENCES public.staff_profiles(account_id) ON DELETE RESTRICT,
  batch_id                  UUID NULL REFERENCES public.recycling_batches(id) ON DELETE RESTRICT,
  category                  public.ewaste_category NOT NULL,
  size_tier                 public.item_size_tier NOT NULL,
  model_description         TEXT NOT NULL CHECK (char_length(trim(model_description)) > 0),
  is_hazardous              BOOLEAN NOT NULL DEFAULT false,
  intake_photo_key          TEXT NOT NULL CHECK (char_length(trim(intake_photo_key)) > 0),
  status                    public.ewaste_item_status NOT NULL DEFAULT 'RECEIVED',
  initial_weight_kg         NUMERIC(8,2) NULL CHECK (initial_weight_kg IS NULL OR initial_weight_kg > 0),
  actual_weight_kg          NUMERIC(8,2) NULL CHECK (actual_weight_kg IS NULL OR actual_weight_kg > 0),
  data_wipe_status          public.data_wipe_status NOT NULL,
  disposition               public.item_disposition NULL,
  collected_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  received_by_tech_at       TIMESTAMPTZ NULL,
  sla_due_at                TIMESTAMPTZ NULL,
  sla_evaluated             BOOLEAN NOT NULL DEFAULT false,
  sla_met                   BOOLEAN NULL,
  sla_evaluated_at          TIMESTAMPTZ NULL,
  disposed_at               TIMESTAMPTZ NULL,
  recycled_at               TIMESTAMPTZ NULL,
  version                   INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  updated_at                TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT chk_item_code_format CHECK (item_code ~ '^APC-[0-9]{6,}$'),
  CONSTRAINT chk_item_weight_pair CHECK ((initial_weight_kg IS NULL) = (actual_weight_kg IS NULL)),
  CONSTRAINT chk_item_no_collector_weight
    CHECK (status NOT IN ('RECEIVED', 'HANDOVER_SUBMITTED') OR (initial_weight_kg IS NULL AND actual_weight_kg IS NULL)),
  CONSTRAINT chk_item_weight_mandatory_post_inspect
    CHECK (status NOT IN ('UNDER_REPAIR', 'REUSED', 'AWAITING_BATCH', 'RECYCLED') OR actual_weight_kg > 0),
  CONSTRAINT chk_item_hazard_wipe_rule
    CHECK ((is_hazardous = true AND data_wipe_status = 'EXEMPT') OR (is_hazardous = false AND data_wipe_status <> 'EXEMPT')),
  CONSTRAINT chk_item_hazard_recycle_only
    CHECK (is_hazardous = false OR (status NOT IN ('UNDER_REPAIR', 'REUSED') AND (disposition IS NULL OR disposition = 'DIRECT_RECYCLE'))),
  CONSTRAINT chk_item_wipe_completed_before_close
    CHECK (status NOT IN ('REUSED', 'AWAITING_BATCH', 'RECYCLED') OR is_hazardous = true OR data_wipe_status <> 'PENDING'),
  -- Allows owner_tech_id = NULL during pending Admin transfer handovers (Tier 1/2/3); strictly NOT NULL on terminal states
  CONSTRAINT chk_item_owner_tech_required
    CHECK (
      (status = 'RECEIVED' AND owner_tech_id IS NULL)
      OR (status IN ('REUSED', 'RECYCLED') AND owner_tech_id IS NOT NULL)
      OR (status IN ('HANDOVER_SUBMITTED', 'INSPECTING', 'UNDER_REPAIR', 'AWAITING_BATCH'))
    ),
  CONSTRAINT chk_item_disposition_lifecycle
    CHECK (
      (status IN ('RECEIVED', 'HANDOVER_SUBMITTED', 'INSPECTING', 'UNDER_REPAIR') AND disposition IS NULL AND disposed_at IS NULL AND disposed_by_tech_id IS NULL)
      OR (status = 'REUSED' AND disposition IN ('DIRECT_REUSE', 'REPAIRED_TO_REUSE') AND disposed_at IS NOT NULL AND disposed_by_tech_id IS NOT NULL AND batch_id IS NULL)
      OR (status = 'AWAITING_BATCH' AND disposition IN ('DIRECT_RECYCLE', 'BER_RECYCLE') AND disposed_at IS NOT NULL AND disposed_by_tech_id IS NOT NULL)
      OR (status = 'RECYCLED' AND disposition IN ('DIRECT_RECYCLE', 'BER_RECYCLE') AND disposed_at IS NOT NULL AND disposed_by_tech_id IS NOT NULL AND batch_id IS NOT NULL)
    ),
  CONSTRAINT chk_item_recycled_at
    CHECK ((status = 'RECYCLED') = (recycled_at IS NOT NULL)),
  CONSTRAINT chk_item_sla_evaluated
    CHECK ((sla_evaluated = true) = (sla_met IS NOT NULL AND sla_evaluated_at IS NOT NULL))
);

CREATE TABLE public.item_repair_tracks (
  id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ewaste_item_id              UUID NOT NULL REFERENCES public.ewaste_items(id) ON DELETE RESTRICT,
  track                       public.repair_track_type NOT NULL,
  status                      public.repair_track_status NOT NULL DEFAULT 'ACTIVE',
  tech_id                     UUID NOT NULL REFERENCES public.staff_profiles(account_id) ON DELETE RESTRICT,
  started_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at                TIMESTAMPTZ NULL,
  ber_inspection_confirmed_at TIMESTAMPTZ NULL,

  CONSTRAINT uq_one_track_per_type_per_item UNIQUE (ewaste_item_id, track),
  CONSTRAINT chk_repair_track_completed     CHECK ((status = 'COMPLETED') = (completed_at IS NOT NULL))
);

CREATE TABLE public.item_material_breakdowns (
  ewaste_item_id UUID PRIMARY KEY REFERENCES public.ewaste_items(id) ON DELETE RESTRICT,
  metals_kg      NUMERIC(8,2) NOT NULL DEFAULT 0 CHECK (metals_kg >= 0),
  plastics_kg    NUMERIC(8,2) NOT NULL DEFAULT 0 CHECK (plastics_kg >= 0),
  pcb_kg         NUMERIC(8,2) NOT NULL DEFAULT 0 CHECK (pcb_kg >= 0),
  batteries_kg   NUMERIC(8,2) NOT NULL DEFAULT 0 CHECK (batteries_kg >= 0),
  other_kg       NUMERIC(8,2) NOT NULL DEFAULT 0 CHECK (other_kg >= 0),
  other_note     VARCHAR(120) NULL,
  recorded_at    TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT chk_materials_positive_sum
    CHECK ((metals_kg + plastics_kg + pcb_kg + batteries_kg + other_kg) > 0),
  CONSTRAINT chk_materials_other_note
    CHECK (
      (other_kg = 0 AND other_note IS NULL)
      OR (other_kg > 0 AND other_note IS NOT NULL AND char_length(trim(other_note)) BETWEEN 1 AND 120)
    )
);

CREATE TABLE public.non_ewaste_rejections (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rejection_code   VARCHAR(10) NOT NULL UNIQUE
                   DEFAULT ('REJ-' || LPAD(nextval('public.seq_rejection_code')::TEXT, 4, '0')),
  booth_slot_id    UUID NOT NULL REFERENCES public.booth_slots(id) ON DELETE RESTRICT,
  queue_ticket_id  UUID NOT NULL REFERENCES public.queue_tickets(id) ON DELETE RESTRICT,
  declared_item_id UUID NULL UNIQUE REFERENCES public.declared_booking_items(id) ON DELETE RESTRICT,
  donor_account_id UUID NULL REFERENCES public.campus_user_profiles(account_id) ON DELETE RESTRICT,
  collector_id     UUID NOT NULL REFERENCES public.staff_profiles(account_id) ON DELETE RESTRICT,
  rejection_reason public.rejection_reason_type NOT NULL,
  notes            TEXT NOT NULL CHECK (char_length(trim(notes)) > 0),
  photo_key        TEXT NOT NULL CHECK (char_length(trim(photo_key)) > 0),
  rejected_at      TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT chk_rejection_code_format CHECK (rejection_code ~ '^REJ-[0-9]{4,}$')
);

CREATE TABLE public.handovers (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  handover_code          VARCHAR(10) NOT NULL UNIQUE
                         DEFAULT ('HND-' || LPAD(nextval('public.seq_handover_code')::TEXT, 3, '0')),
  origin                 public.handover_origin NOT NULL DEFAULT 'COLLECTOR',
  booth_slot_id          UUID NULL REFERENCES public.booth_slots(id) ON DELETE RESTRICT,
  collector_id           UUID NULL REFERENCES public.staff_profiles(account_id) ON DELETE RESTRICT,
  source_tech_id         UUID NULL REFERENCES public.staff_profiles(account_id) ON DELETE RESTRICT,
  reassigned_by_admin_id UUID NULL REFERENCES public.staff_profiles(account_id) ON DELETE RESTRICT,
  reassignment_reason    TEXT NULL,
  assigned_tech_id       UUID NOT NULL REFERENCES public.staff_profiles(account_id) ON DELETE RESTRICT,
  status                 public.handover_status NOT NULL DEFAULT 'AWAITING',
  placement_confirmed_at TIMESTAMPTZ NULL,
  submitted_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  confirmed_at           TIMESTAMPTZ NULL,
  cancelled_at           TIMESTAMPTZ NULL,
  version                INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),

  CONSTRAINT chk_handover_code_format CHECK (handover_code ~ '^HND-[0-9]{3,}$'),
  CONSTRAINT chk_handover_origin_fields
    CHECK (
      (
        origin = 'COLLECTOR'
        AND booth_slot_id IS NOT NULL
        AND collector_id IS NOT NULL
        AND placement_confirmed_at IS NOT NULL
        AND collector_id <> assigned_tech_id
        AND (
          (source_tech_id IS NULL AND reassigned_by_admin_id IS NULL AND reassignment_reason IS NULL)
          OR (reassigned_by_admin_id IS NOT NULL AND reassignment_reason IS NOT NULL AND char_length(trim(reassignment_reason)) > 0)
        )
      )
      OR (
        origin = 'ADMIN_REASSIGN'
        AND booth_slot_id IS NULL
        AND collector_id IS NULL
        AND placement_confirmed_at IS NULL
        AND source_tech_id IS NOT NULL
        AND reassigned_by_admin_id IS NOT NULL
        AND reassignment_reason IS NOT NULL
        AND char_length(trim(reassignment_reason)) > 0
      )
    ),
  CONSTRAINT chk_handover_status_ts
    CHECK (
      (status = 'AWAITING'  AND confirmed_at IS NULL AND cancelled_at IS NULL)
      OR (status = 'CONFIRMED' AND confirmed_at IS NOT NULL AND cancelled_at IS NULL)
      OR (status = 'CANCELLED' AND confirmed_at IS NULL AND cancelled_at IS NOT NULL)
    )
);

CREATE TABLE public.handover_items (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  handover_id     UUID NOT NULL REFERENCES public.handovers(id) ON DELETE CASCADE,
  ewaste_item_id  UUID NOT NULL REFERENCES public.ewaste_items(id) ON DELETE RESTRICT,
  checked_by_tech BOOLEAN NOT NULL DEFAULT false,
  checked_at      TIMESTAMPTZ NULL,

  CONSTRAINT uq_handover_item_pair UNIQUE (handover_id, ewaste_item_id),
  CONSTRAINT chk_handover_item_checked CHECK ((checked_by_tech = true) = (checked_at IS NOT NULL))
);

-- ----------------------------------------------------------------------------
-- MODULE 4: POINTS / REWARDS (Tables 23-27)
-- ----------------------------------------------------------------------------

CREATE TABLE public.reward_catalog_items (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reward_code         VARCHAR(10) NOT NULL UNIQUE
                      DEFAULT ('RWD-' || LPAD(nextval('public.seq_reward_code')::TEXT, 4, '0')),
  name                VARCHAR(120) NOT NULL CHECK (char_length(trim(name)) > 0),
  category            public.reward_category NOT NULL,
  description         TEXT NULL,
  points_cost         INTEGER NOT NULL CHECK (points_cost > 0),
  stock_quantity      INTEGER NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
  valid_days          INTEGER NOT NULL CHECK (valid_days > 0),
  is_active           BOOLEAN NOT NULL DEFAULT true,
  created_by_admin_id UUID NOT NULL REFERENCES public.staff_profiles(account_id) ON DELETE RESTRICT,
  version             INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT chk_reward_code_format CHECK (reward_code ~ '^RWD-[0-9]{4,}$')
);

CREATE TABLE public.voucher_redemptions (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  voucher_code             VARCHAR(12) NOT NULL UNIQUE
                           DEFAULT ('VCH-' || LPAD(nextval('public.seq_voucher_code')::TEXT, 5, '0')),
  idempotency_key          VARCHAR(128) NOT NULL UNIQUE CHECK (char_length(trim(idempotency_key)) > 0),
  campus_user_id           UUID NOT NULL REFERENCES public.campus_user_profiles(account_id) ON DELETE RESTRICT,
  reward_item_id           UUID NOT NULL REFERENCES public.reward_catalog_items(id) ON DELETE RESTRICT,
  reward_name_snapshot     VARCHAR(120) NOT NULL,
  reward_category_snapshot public.reward_category NOT NULL,
  points_spent_snapshot    INTEGER NOT NULL CHECK (points_spent_snapshot > 0),
  status                   public.voucher_status NOT NULL DEFAULT 'ACTIVE',
  redeemed_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at               TIMESTAMPTZ NOT NULL,

  CONSTRAINT chk_voucher_code_format CHECK (voucher_code ~ '^VCH-[0-9]{5,}$'),
  CONSTRAINT chk_voucher_expiry      CHECK (expires_at > redeemed_at)
);

CREATE TABLE public.user_point_transactions (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campus_user_id        UUID NOT NULL REFERENCES public.campus_user_profiles(account_id) ON DELETE RESTRICT,
  transaction_type      public.user_point_tx_type NOT NULL,
  eco_points_delta      INTEGER NOT NULL CHECK (eco_points_delta >= 0),
  reward_points_delta   INTEGER NOT NULL,
  ewaste_item_id        UUID NULL UNIQUE REFERENCES public.ewaste_items(id) ON DELETE RESTRICT,
  voucher_redemption_id UUID NULL UNIQUE REFERENCES public.voucher_redemptions(id) ON DELETE RESTRICT,
  rate_per_kg_snapshot  INTEGER NULL CHECK (rate_per_kg_snapshot IS NULL OR rate_per_kg_snapshot > 0),
  weight_kg_snapshot    NUMERIC(8,2) NULL CHECK (weight_kg_snapshot IS NULL OR weight_kg_snapshot > 0),
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT chk_user_point_tx_shape
    CHECK (
      (
        transaction_type = 'ECO_POINTS_AWARDED'
        AND eco_points_delta >= 1
        AND reward_points_delta = eco_points_delta
        AND ewaste_item_id IS NOT NULL
        AND voucher_redemption_id IS NULL
        AND rate_per_kg_snapshot IS NOT NULL
        AND weight_kg_snapshot IS NOT NULL
      )
      OR (
        transaction_type = 'REWARD_REDEEMED'
        AND eco_points_delta = 0
        AND reward_points_delta < 0
        AND ewaste_item_id IS NULL
        AND voucher_redemption_id IS NOT NULL
        AND rate_per_kg_snapshot IS NULL
        AND weight_kg_snapshot IS NULL
      )
    )
);

CREATE TABLE public.staff_payouts (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payout_code      VARCHAR(10) NOT NULL UNIQUE
                   DEFAULT ('PAY-' || LPAD(nextval('public.seq_payout_code')::TEXT, 4, '0')),
  idempotency_key  VARCHAR(128) NOT NULL UNIQUE CHECK (char_length(trim(idempotency_key)) > 0),
  staff_account_id UUID NOT NULL REFERENCES public.staff_profiles(account_id) ON DELETE RESTRICT,
  points_redeemed  NUMERIC(10,2) NOT NULL CHECK (points_redeemed > 0),
  status           public.payout_status NOT NULL DEFAULT 'PAID',
  paid_at          TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT chk_payout_code_format CHECK (payout_code ~ '^PAY-[0-9]{4,}$')
);

CREATE TABLE public.staff_ops_ledger_entries (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_group_id UUID NOT NULL DEFAULT gen_random_uuid(),
  staff_account_id     UUID NOT NULL REFERENCES public.staff_profiles(account_id) ON DELETE RESTRICT,
  debit_account        public.ops_ledger_account NOT NULL,
  credit_account       public.ops_ledger_account NOT NULL,
  entry_type           public.ops_ledger_entry_type NOT NULL,
  amount               NUMERIC(10,2) NOT NULL CHECK (amount >= 0),
  booth_slot_id        UUID NULL REFERENCES public.booth_slots(id) ON DELETE RESTRICT,
  ewaste_item_id       UUID NULL UNIQUE REFERENCES public.ewaste_items(id) ON DELETE RESTRICT,
  weekly_roster_id     UUID NULL REFERENCES public.weekly_rosters(id) ON DELETE RESTRICT,
  payout_id            UUID NULL UNIQUE REFERENCES public.staff_payouts(id) ON DELETE RESTRICT,
  note                 TEXT NULL,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT chk_staff_ledger_diff_accounts CHECK (debit_account <> credit_account),
  CONSTRAINT chk_staff_ledger_double_entry_rules
    CHECK (
      (entry_type = 'INITIAL_STAKE'              AND debit_account = 'SYSTEM_OPS_POOL'         AND credit_account = 'COLLECTOR_DEPOSIT_STAKE' AND amount > 0)
      OR (entry_type = 'STAKE_TOP_UP'            AND debit_account = 'SYSTEM_OPS_POOL'         AND credit_account = 'COLLECTOR_DEPOSIT_STAKE' AND amount > 0  AND booth_slot_id IS NOT NULL)
      OR (entry_type = 'SHIFT_REWARD'            AND debit_account = 'SYSTEM_OPS_POOL'         AND credit_account = 'STAFF_OPS_POINTS'        AND amount > 0  AND booth_slot_id IS NOT NULL)
      OR (entry_type = 'NO_SHOW_PENALTY'         AND debit_account = 'COLLECTOR_DEPOSIT_STAKE' AND credit_account = 'SYSTEM_OPS_POOL'         AND amount >= 0 AND booth_slot_id IS NOT NULL)
      OR (entry_type = 'STAKE_ADMIN_RESET'       AND debit_account = 'SYSTEM_OPS_POOL'         AND credit_account = 'COLLECTOR_DEPOSIT_STAKE' AND amount > 0)
      OR (entry_type = 'WEEKLY_MISS_PENALTY'     AND debit_account = 'STAFF_OPS_POINTS'        AND credit_account = 'SYSTEM_OPS_POOL'         AND amount >= 0 AND weekly_roster_id IS NOT NULL)
      OR (entry_type = 'TECH_DISPOSITION_REWARD' AND debit_account = 'SYSTEM_OPS_POOL'         AND credit_account = 'STAFF_OPS_POINTS'        AND amount > 0  AND ewaste_item_id IS NOT NULL)
      OR (entry_type = 'CASH_PAYOUT'             AND debit_account = 'STAFF_OPS_POINTS'        AND credit_account = 'PAYOUT_DISBURSED'        AND amount > 0  AND payout_id IS NOT NULL)
    )
);

-- ----------------------------------------------------------------------------
-- MODULE 5: AUDIT, SETTINGS & REPORTS (Tables 28-31; virtual_clock_state = Table 4)
-- ----------------------------------------------------------------------------

CREATE TABLE public.audit_logs (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  log_code           VARCHAR(12) NOT NULL UNIQUE
                     DEFAULT ('LOG-' || LPAD(nextval('public.seq_audit_log_code')::TEXT, 4, '0')),
  actor_account_id   UUID NULL REFERENCES public.accounts(id) ON DELETE RESTRICT,
  actor_role         public.audit_actor_role NOT NULL,
  event_type         VARCHAR(60) NOT NULL CHECK (char_length(trim(event_type)) > 0),
  target_entity_type VARCHAR(40) NOT NULL CHECK (char_length(trim(target_entity_type)) > 0),
  target_entity_id   UUID NULL,
  target_record_code VARCHAR(24) NULL,
  reason             TEXT NULL,
  before_data        JSONB NULL,
  after_data         JSONB NULL,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT chk_audit_log_code_format CHECK (log_code ~ '^LOG-[0-9]{4,}$'),
  CONSTRAINT chk_audit_actor_system    CHECK ((actor_role = 'SYSTEM') = (actor_account_id IS NULL))
);

CREATE TABLE public.notifications (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_account_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  notification_type    VARCHAR(50) NOT NULL
                       CHECK (notification_type NOT IN ('CALLED', 'SKIPPED', 'EVICTED')),
  category             public.notification_category NOT NULL DEFAULT 'OPERATIONS',
  title                VARCHAR(160) NOT NULL CHECK (char_length(trim(title)) > 0),
  message              TEXT NOT NULL CHECK (char_length(trim(message)) > 0),
  target_url           TEXT NULL,
  ref_id               VARCHAR(64) NULL,
  is_read              BOOLEAN NOT NULL DEFAULT false,
  read_at              TIMESTAMPTZ NULL,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT chk_notification_read_ts CHECK ((is_read = true) = (read_at IS NOT NULL))
);

CREATE TABLE public.system_settings (
  id                              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  singleton_guard                 BOOLEAN NOT NULL UNIQUE DEFAULT true CHECK (singleton_guard = true),
  user_direct_reuse_pts_per_kg    INTEGER NOT NULL DEFAULT 30  CHECK (user_direct_reuse_pts_per_kg > 0),
  user_repaired_reuse_pts_per_kg  INTEGER NOT NULL DEFAULT 26  CHECK (user_repaired_reuse_pts_per_kg > 0),
  user_recycle_pts_per_kg         INTEGER NOT NULL DEFAULT 15  CHECK (user_recycle_pts_per_kg > 0),
  tech_repaired_reuse_pts         INTEGER NOT NULL DEFAULT 10  CHECK (tech_repaired_reuse_pts >= 0),
  tech_direct_reuse_pts           INTEGER NOT NULL DEFAULT 5   CHECK (tech_direct_reuse_pts >= 0),
  tech_recycle_pts                INTEGER NOT NULL DEFAULT 3   CHECK (tech_recycle_pts >= 0),
  tech_normal_sla_hours           INTEGER NOT NULL DEFAULT 120 CHECK (tech_normal_sla_hours > 0),
  tech_hazardous_sla_hours        INTEGER NOT NULL DEFAULT 72  CHECK (tech_hazardous_sla_hours > 0),
  collector_first_shift_pts       INTEGER NOT NULL DEFAULT 30  CHECK (collector_first_shift_pts >= 0),
  collector_extra_shift_pts       INTEGER NOT NULL DEFAULT 20  CHECK (collector_extra_shift_pts >= 0),
  collector_no_show_stake_penalty INTEGER NOT NULL DEFAULT 25  CHECK (collector_no_show_stake_penalty BETWEEN 1 AND 75),
  collector_weekly_miss_penalty   INTEGER NOT NULL DEFAULT 10  CHECK (collector_weekly_miss_penalty >= 0),
  collector_grace_days            INTEGER NOT NULL DEFAULT 28  CHECK (collector_grace_days >= 0),
  co2_kg_per_kg                   NUMERIC(5,2) NOT NULL DEFAULT 1.39 CHECK (co2_kg_per_kg > 0),
  booth_venue_name                VARCHAR(120) NOT NULL DEFAULT 'Atrium Booth A · Level 3 Atrium',
  version                         INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  updated_by_admin_id             UUID NULL REFERENCES public.staff_profiles(account_id) ON DELETE RESTRICT,
  updated_at                      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.report_exports (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  export_code             VARCHAR(12) NOT NULL UNIQUE
                          DEFAULT ('RPT-' || LPAD(nextval('public.seq_report_export_code')::TEXT, 4, '0')),
  period_type             public.report_export_period NOT NULL,
  date_start              DATE NOT NULL,
  date_end                DATE NOT NULL,
  format                  VARCHAR(10) NOT NULL DEFAULT 'PDF' CHECK (format IN ('PDF')),
  status                  VARCHAR(20) NOT NULL DEFAULT 'COMPLETED' CHECK (status IN ('COMPLETED')),
  requested_by_admin_id   UUID NOT NULL REFERENCES public.staff_profiles(account_id) ON DELETE RESTRICT,
  requester_name_snapshot VARCHAR(120) NOT NULL CHECK (char_length(trim(requester_name_snapshot)) > 0),
  metrics_snapshot        JSONB NOT NULL CHECK (jsonb_typeof(metrics_snapshot) = 'object'),
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT chk_report_export_code_format CHECK (export_code ~ '^RPT-[0-9]{4,}$'),
  CONSTRAINT chk_report_export_dates       CHECK (date_end >= date_start)
);

-- ============================================================================
-- 4. PARTIAL UNIQUE INDEXES & QUERY INDEXES
-- ============================================================================

-- Business-rule partial unique indexes
CREATE UNIQUE INDEX uq_one_pending_drop_per_slot
  ON public.slot_drop_requests (booth_slot_id)
  WHERE status = 'PENDING';

CREATE UNIQUE INDEX uq_one_active_booking_per_user
  ON public.priority_bookings (campus_user_id)
  WHERE status = 'CONFIRMED';

CREATE UNIQUE INDEX uq_active_priority_ticket_per_slot
  ON public.priority_bookings (booth_slot_id, priority_ticket_code)
  WHERE status = 'CONFIRMED';

CREATE UNIQUE INDEX uq_active_queue_ticket_per_user
  ON public.queue_tickets (booth_slot_id, campus_user_id)
  WHERE campus_user_id IS NOT NULL AND status IN ('WAITING', 'CALLED', 'SKIPPED', 'SERVING');

CREATE UNIQUE INDEX uq_active_queue_ticket_per_guest
  ON public.queue_tickets (booth_slot_id, guest_session_id)
  WHERE guest_session_id IS NOT NULL AND status IN ('WAITING', 'CALLED', 'SKIPPED', 'SERVING');

CREATE UNIQUE INDEX uq_one_active_track_per_item
  ON public.item_repair_tracks (ewaste_item_id)
  WHERE status = 'ACTIVE';

-- Query performance indexes
CREATE INDEX idx_user_strikes_user_issued       ON public.user_strikes (campus_user_id, issued_at DESC);
CREATE INDEX idx_booth_slots_roster_start       ON public.booth_slots (weekly_roster_id, starts_at);
CREATE INDEX idx_booth_slots_collector_status   ON public.booth_slots (collector_id, status);
CREATE INDEX idx_declared_items_booking         ON public.declared_booking_items (priority_booking_id);
CREATE INDEX idx_queue_tickets_live_order       ON public.queue_tickets (booth_slot_id, status, queue_position);
CREATE INDEX idx_queue_tickets_guest_session    ON public.queue_tickets (guest_session_id);
CREATE INDEX idx_ewaste_items_owner_status      ON public.ewaste_items (owner_tech_id, status);
CREATE INDEX idx_ewaste_items_donor_date        ON public.ewaste_items (donor_account_id, collected_at DESC);
CREATE INDEX idx_ewaste_items_batch             ON public.ewaste_items (batch_id);
CREATE INDEX idx_ewaste_items_ticket            ON public.ewaste_items (queue_ticket_id);
CREATE INDEX idx_rejections_ticket              ON public.non_ewaste_rejections (queue_ticket_id);
CREATE INDEX idx_rejections_donor               ON public.non_ewaste_rejections (donor_account_id, rejected_at DESC);
CREATE INDEX idx_handovers_tech_status          ON public.handovers (assigned_tech_id, status);
CREATE INDEX idx_handovers_tiebreaker           ON public.handovers (assigned_tech_id, confirmed_at DESC) WHERE origin = 'COLLECTOR';
CREATE INDEX idx_handovers_source_tech          ON public.handovers (source_tech_id) WHERE source_tech_id IS NOT NULL;
CREATE INDEX idx_handover_items_item            ON public.handover_items (ewaste_item_id);
CREATE INDEX idx_batches_tech_status            ON public.recycling_batches (tech_id, status);
CREATE INDEX idx_batches_status                 ON public.recycling_batches (status);
CREATE INDEX idx_user_pts_user_date             ON public.user_point_transactions (campus_user_id, created_at DESC);
CREATE INDEX idx_user_pts_leaderboard           ON public.user_point_transactions (transaction_type, created_at);
CREATE INDEX idx_staff_ledger_staff_date        ON public.staff_ops_ledger_entries (staff_account_id, created_at DESC);
CREATE INDEX idx_staff_ledger_group             ON public.staff_ops_ledger_entries (transaction_group_id);
CREATE INDEX idx_staff_payouts_staff_date       ON public.staff_payouts (staff_account_id, paid_at DESC);
CREATE INDEX idx_vouchers_user_status           ON public.voucher_redemptions (campus_user_id, status);
CREATE INDEX idx_audit_event_date               ON public.audit_logs (event_type, created_at DESC);
CREATE INDEX idx_audit_role_date                ON public.audit_logs (actor_role, created_at DESC);
CREATE INDEX idx_audit_record_code              ON public.audit_logs (target_record_code);
CREATE INDEX idx_audit_actor                    ON public.audit_logs (actor_account_id);
CREATE INDEX idx_notifications_recipient_unread ON public.notifications (recipient_account_id, is_read, created_at DESC);
CREATE INDEX idx_notifications_recipient_cat    ON public.notifications (recipient_account_id, category, created_at DESC);
CREATE INDEX idx_report_exports_created         ON public.report_exports (created_at DESC);

-- ============================================================================
-- 5. TRIGGERS & DATABASE INTEGRITY FUNCTIONS
-- ============================================================================

-- 5.1 Auto-maintain updated_at timestamps (virtual-clock aware; real wall time for virtual_clock_state)
CREATE OR REPLACE FUNCTION public.trg_set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.updated_at IS NOT DISTINCT FROM OLD.updated_at THEN
    NEW.updated_at := public.app_now();
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.trg_set_real_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER set_updated_at_accounts             BEFORE UPDATE ON public.accounts             FOR EACH ROW EXECUTE FUNCTION public.trg_set_updated_at();
CREATE TRIGGER set_updated_at_campus_user_profiles BEFORE UPDATE ON public.campus_user_profiles FOR EACH ROW EXECUTE FUNCTION public.trg_set_updated_at();
CREATE TRIGGER set_updated_at_staff_profiles       BEFORE UPDATE ON public.staff_profiles       FOR EACH ROW EXECUTE FUNCTION public.trg_set_updated_at();
CREATE TRIGGER set_updated_at_virtual_clock_state  BEFORE UPDATE ON public.virtual_clock_state  FOR EACH ROW EXECUTE FUNCTION public.trg_set_real_updated_at();
CREATE TRIGGER set_updated_at_booth_slots          BEFORE UPDATE ON public.booth_slots          FOR EACH ROW EXECUTE FUNCTION public.trg_set_updated_at();
CREATE TRIGGER set_updated_at_priority_bookings    BEFORE UPDATE ON public.priority_bookings    FOR EACH ROW EXECUTE FUNCTION public.trg_set_updated_at();
CREATE TRIGGER set_updated_at_guest_sessions       BEFORE UPDATE ON public.guest_sessions       FOR EACH ROW EXECUTE FUNCTION public.trg_set_updated_at();
CREATE TRIGGER set_updated_at_queue_tickets        BEFORE UPDATE ON public.queue_tickets        FOR EACH ROW EXECUTE FUNCTION public.trg_set_updated_at();
CREATE TRIGGER set_updated_at_ewaste_items         BEFORE UPDATE ON public.ewaste_items         FOR EACH ROW EXECUTE FUNCTION public.trg_set_updated_at();
CREATE TRIGGER set_updated_at_authorized_recyclers BEFORE UPDATE ON public.authorized_recyclers FOR EACH ROW EXECUTE FUNCTION public.trg_set_updated_at();
CREATE TRIGGER set_updated_at_reward_catalog_items BEFORE UPDATE ON public.reward_catalog_items FOR EACH ROW EXECUTE FUNCTION public.trg_set_updated_at();
CREATE TRIGGER set_updated_at_system_settings      BEFORE UPDATE ON public.system_settings      FOR EACH ROW EXECUTE FUNCTION public.trg_set_updated_at();

-- 5.2 Auto-bump optimistic locking version when caller does not manually increment it
CREATE OR REPLACE FUNCTION public.trg_bump_version()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.version = OLD.version THEN
    NEW.version := OLD.version + 1;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER bump_version_pending_photos         BEFORE UPDATE ON public.pending_photos         FOR EACH ROW EXECUTE FUNCTION public.trg_bump_version();
CREATE TRIGGER bump_version_ewaste_items           BEFORE UPDATE ON public.ewaste_items           FOR EACH ROW EXECUTE FUNCTION public.trg_bump_version();
CREATE TRIGGER bump_version_declared_booking_items BEFORE UPDATE ON public.declared_booking_items FOR EACH ROW EXECUTE FUNCTION public.trg_bump_version();
CREATE TRIGGER bump_version_queue_tickets          BEFORE UPDATE ON public.queue_tickets          FOR EACH ROW EXECUTE FUNCTION public.trg_bump_version();
CREATE TRIGGER bump_version_recycling_batches      BEFORE UPDATE ON public.recycling_batches      FOR EACH ROW EXECUTE FUNCTION public.trg_bump_version();
CREATE TRIGGER bump_version_handovers              BEFORE UPDATE ON public.handovers              FOR EACH ROW EXECUTE FUNCTION public.trg_bump_version();
CREATE TRIGGER bump_version_reward_catalog_items   BEFORE UPDATE ON public.reward_catalog_items   FOR EACH ROW EXECUTE FUNCTION public.trg_bump_version();
CREATE TRIGGER bump_version_system_settings        BEFORE UPDATE ON public.system_settings        FOR EACH ROW EXECUTE FUNCTION public.trg_bump_version();

-- 5.3 Enforce strict donor vs. staff subtype role isolation
CREATE OR REPLACE FUNCTION public.trg_enforce_campus_user_role()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_role public.account_role;
BEGIN
  SELECT role INTO v_role FROM public.accounts WHERE id = NEW.account_id;
  IF v_role IS DISTINCT FROM 'CAMPUS_USER' THEN
    RAISE EXCEPTION 'campus_user_profiles requires accounts.role = CAMPUS_USER (got %)', v_role;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER enforce_campus_user_role
  BEFORE INSERT OR UPDATE ON public.campus_user_profiles
  FOR EACH ROW EXECUTE FUNCTION public.trg_enforce_campus_user_role();

CREATE OR REPLACE FUNCTION public.trg_enforce_staff_role()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_role public.account_role;
BEGIN
  SELECT role INTO v_role FROM public.accounts WHERE id = NEW.account_id;
  IF v_role IS NULL OR v_role = 'CAMPUS_USER' THEN
    RAISE EXCEPTION 'staff_profiles cannot reference a CAMPUS_USER account';
  END IF;

  IF v_role = 'COLLECTOR' THEN
    IF NEW.deposit_stake_pts IS NULL OR NEW.ops_points_balance IS NULL OR NEW.passkey_hash IS NOT NULL THEN
      RAISE EXCEPTION 'COLLECTOR staff_profiles requires deposit_stake_pts & ops_points_balance NOT NULL and passkey_hash NULL';
    END IF;
  ELSIF v_role = 'TECHNICIAN' THEN
    IF NEW.deposit_stake_pts IS NOT NULL OR NEW.ops_points_balance IS NULL OR NEW.passkey_hash IS NOT NULL THEN
      RAISE EXCEPTION 'TECHNICIAN staff_profiles requires ops_points_balance NOT NULL and deposit_stake_pts & passkey_hash NULL';
    END IF;
  ELSIF v_role = 'ADMIN' THEN
    IF NEW.deposit_stake_pts IS NOT NULL OR NEW.ops_points_balance IS NOT NULL THEN
      RAISE EXCEPTION 'ADMIN staff_profiles requires deposit_stake_pts & ops_points_balance NULL';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER enforce_staff_role
  BEFORE INSERT OR UPDATE ON public.staff_profiles
  FOR EACH ROW EXECUTE FUNCTION public.trg_enforce_staff_role();

-- 5.4 Supabase Auth trigger: create Campus User account upon 24h email verification
CREATE OR REPLACE FUNCTION public.handle_campus_user_email_verified()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_full_name     TEXT;
  v_signup_type   TEXT;
  v_just_verified BOOLEAN := false;
BEGIN
  v_signup_type := NEW.raw_user_meta_data->>'signup_type';

  -- Requires explicit signup_type = 'CAMPUS_USER' from the Campus User sign-up form
  -- so Dashboard-created Admins and Admin-invited Staff never trigger Campus User provisioning.
  IF v_signup_type = 'CAMPUS_USER' AND NEW.email_confirmed_at IS NOT NULL THEN
    IF TG_OP = 'INSERT' THEN
      v_just_verified := true;
    ELSIF OLD.email_confirmed_at IS NULL THEN
      v_just_verified := true;
    END IF;
  END IF;

  IF v_just_verified
     AND NOT EXISTS (SELECT 1 FROM public.accounts WHERE id = NEW.id)
  THEN
    v_full_name := NULLIF(trim(COALESCE(NEW.raw_user_meta_data->>'full_name', '')), '');
    IF v_full_name IS NULL THEN
      v_full_name := split_part(NEW.email, '@', 1);
    END IF;

    INSERT INTO public.accounts (id, role, full_name, email, status)
    VALUES (NEW.id, 'CAMPUS_USER', v_full_name, lower(NEW.email), 'ACTIVE');

    INSERT INTO public.campus_user_profiles (account_id)
    VALUES (NEW.id);
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_verified ON auth.users;
CREATE TRIGGER on_auth_user_verified
  AFTER INSERT OR UPDATE OF email_confirmed_at ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_campus_user_email_verified();

-- 5.5 Enforce max 5 declared items per Priority booking
CREATE OR REPLACE FUNCTION public.trg_enforce_max_declared_items()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_count INT;
BEGIN
  SELECT COUNT(*) INTO v_count
  FROM public.declared_booking_items
  WHERE priority_booking_id = NEW.priority_booking_id;

  IF v_count >= 5 THEN
    RAISE EXCEPTION 'Priority booking cannot declare more than 5 items';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER enforce_max_declared_items
  BEFORE INSERT ON public.declared_booking_items
  FOR EACH ROW EXECUTE FUNCTION public.trg_enforce_max_declared_items();

-- 5.6 Enforce combined 5-item Normal Queue visit cap (Accepted + Rejected) unless Direct Walk-In
CREATE OR REPLACE FUNCTION public.trg_enforce_visit_item_cap()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_direct BOOLEAN;
  v_total  INT;
BEGIN
  SELECT is_direct_walk_in INTO v_direct
  FROM public.queue_tickets
  WHERE id = NEW.queue_ticket_id
  FOR UPDATE;

  IF v_direct = false THEN
    SELECT
      (SELECT COUNT(*) FROM public.ewaste_items WHERE queue_ticket_id = NEW.queue_ticket_id) +
      (SELECT COUNT(*) FROM public.non_ewaste_rejections WHERE queue_ticket_id = NEW.queue_ticket_id)
    INTO v_total;

    IF v_total >= 5 THEN
      RAISE EXCEPTION 'Combined 5-item visit cap reached for queue_ticket_id % (accepted + rejected)', NEW.queue_ticket_id;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER enforce_visit_cap_ewaste
  BEFORE INSERT ON public.ewaste_items
  FOR EACH ROW EXECUTE FUNCTION public.trg_enforce_visit_item_cap();

CREATE TRIGGER enforce_visit_cap_rejections
  BEFORE INSERT ON public.non_ewaste_rejections
  FOR EACH ROW EXECUTE FUNCTION public.trg_enforce_visit_item_cap();

-- 5.7 Enforce Collector field immutability, locked weights, and irreversible batch lock
CREATE OR REPLACE FUNCTION public.trg_enforce_ewaste_item_immutability()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.status <> 'RECEIVED' THEN
    IF NEW.category IS DISTINCT FROM OLD.category
       OR NEW.size_tier IS DISTINCT FROM OLD.size_tier
       OR NEW.is_hazardous IS DISTINCT FROM OLD.is_hazardous
       OR NEW.intake_photo_key IS DISTINCT FROM OLD.intake_photo_key
       OR NEW.collected_by_collector_id IS DISTINCT FROM OLD.collected_by_collector_id
       OR NEW.donor_account_id IS DISTINCT FROM OLD.donor_account_id
    THEN
      RAISE EXCEPTION 'Collector fields (category, size_tier, is_hazardous, photo, collector, donor) are immutable after leaving RECEIVED';
    END IF;
  END IF;

  IF OLD.initial_weight_kg IS NOT NULL AND NEW.initial_weight_kg IS DISTINCT FROM OLD.initial_weight_kg THEN
    RAISE EXCEPTION 'initial_weight_kg is immutable once recorded';
  END IF;

  IF OLD.status IN ('REUSED', 'AWAITING_BATCH', 'RECYCLED') THEN
    IF NEW.actual_weight_kg IS DISTINCT FROM OLD.actual_weight_kg
       OR NEW.disposition IS DISTINCT FROM OLD.disposition
       OR NEW.data_wipe_status IS DISTINCT FROM OLD.data_wipe_status
       OR NEW.disposed_by_tech_id IS DISTINCT FROM OLD.disposed_by_tech_id
       OR NEW.sla_evaluated IS DISTINCT FROM OLD.sla_evaluated
       OR NEW.sla_met IS DISTINCT FROM OLD.sla_met
    THEN
      RAISE EXCEPTION 'Weight, disposition, wipe status, and SLA settlement are immutable once item reaches %', OLD.status;
    END IF;
  END IF;

  IF OLD.batch_id IS NOT NULL AND NEW.batch_id IS DISTINCT FROM OLD.batch_id THEN
    RAISE EXCEPTION 'batch_id is irreversible once locked into a recycling batch';
  END IF;

  IF OLD.batch_id IS NOT NULL AND NEW.owner_tech_id IS DISTINCT FROM OLD.owner_tech_id THEN
    RAISE EXCEPTION 'Cannot reassign item once locked in a recycling batch';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER enforce_ewaste_item_immutability
  BEFORE UPDATE ON public.ewaste_items
  FOR EACH ROW EXECUTE FUNCTION public.trg_enforce_ewaste_item_immutability();

-- 5.8 Enforce 5-material breakdown sums exactly to ewaste_items.actual_weight_kg (integer-gram x100)
CREATE OR REPLACE FUNCTION public.trg_enforce_material_weight_sum()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_actual_kg NUMERIC(8,2);
  v_sum_100   BIGINT;
  v_act_100   BIGINT;
BEGIN
  SELECT actual_weight_kg INTO v_actual_kg
  FROM public.ewaste_items
  WHERE id = NEW.ewaste_item_id;

  IF v_actual_kg IS NULL THEN
    RAISE EXCEPTION 'Cannot record 5-material breakdown while ewaste_items.actual_weight_kg is NULL';
  END IF;

  v_sum_100 := ROUND((NEW.metals_kg + NEW.plastics_kg + NEW.pcb_kg + NEW.batteries_kg + NEW.other_kg) * 100);
  v_act_100 := ROUND(v_actual_kg * 100);

  IF v_sum_100 <> v_act_100 THEN
    RAISE EXCEPTION '5-material sum (% kg) must equal actual_weight_kg (% kg)',
      (NEW.metals_kg + NEW.plastics_kg + NEW.pcb_kg + NEW.batteries_kg + NEW.other_kg), v_actual_kg;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER enforce_material_weight_sum
  BEFORE INSERT OR UPDATE ON public.item_material_breakdowns
  FOR EACH ROW EXECUTE FUNCTION public.trg_enforce_material_weight_sum();

-- 5.9 Prevent an e-waste item from belonging to > 1 active AWAITING handover simultaneously
-- (Allows historical CONFIRMED Collector handovers followed by later ADMIN_REASSIGN handovers)
CREATE OR REPLACE FUNCTION public.trg_enforce_single_awaiting_handover_per_item()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.handover_items hi
    JOIN public.handovers h ON h.id = hi.handover_id
    WHERE hi.ewaste_item_id = NEW.ewaste_item_id
      AND h.status = 'AWAITING'
      AND hi.handover_id <> NEW.handover_id
  ) THEN
    RAISE EXCEPTION 'ewaste_item % already belongs to an active AWAITING handover', NEW.ewaste_item_id;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER enforce_single_awaiting_handover_per_item
  BEFORE INSERT ON public.handover_items
  FOR EACH ROW EXECUTE FUNCTION public.trg_enforce_single_awaiting_handover_per_item();

-- 5.10 Auto-format & enforce electronic_recycle_receipts.receipt_code = 'RCP-' || batch_code
CREATE OR REPLACE FUNCTION public.trg_sync_receipt_code()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_batch_code VARCHAR(10);
BEGIN
  SELECT batch_code INTO v_batch_code
  FROM public.recycling_batches
  WHERE id = NEW.batch_id;

  IF NEW.receipt_code IS NULL THEN
    NEW.receipt_code := 'RCP-' || v_batch_code;
  ELSIF NEW.receipt_code <> ('RCP-' || v_batch_code) THEN
    RAISE EXCEPTION 'receipt_code (%) must match RCP-%', NEW.receipt_code, v_batch_code;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER sync_receipt_code
  BEFORE INSERT ON public.electronic_recycle_receipts
  FOR EACH ROW EXECUTE FUNCTION public.trg_sync_receipt_code();

-- 5.11 Strictly immutable append-only guard on audit_logs, ledgers, and report_exports
CREATE OR REPLACE FUNCTION public.trg_forbid_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Table %.% is append-only and immutable (UPDATE and DELETE are forbidden)', TG_TABLE_SCHEMA, TG_TABLE_NAME;
END;
$$;

CREATE TRIGGER forbid_mutation_audit_logs
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.trg_forbid_mutation();

CREATE TRIGGER forbid_mutation_user_point_transactions
  BEFORE UPDATE OR DELETE ON public.user_point_transactions
  FOR EACH ROW EXECUTE FUNCTION public.trg_forbid_mutation();

CREATE TRIGGER forbid_mutation_staff_ops_ledger_entries
  BEFORE UPDATE OR DELETE ON public.staff_ops_ledger_entries
  FOR EACH ROW EXECUTE FUNCTION public.trg_forbid_mutation();

CREATE TRIGGER forbid_mutation_report_exports
  BEFORE UPDATE OR DELETE ON public.report_exports
  FOR EACH ROW EXECUTE FUNCTION public.trg_forbid_mutation();

-- ============================================================================
-- 6. INITIAL SEED DATA (SINGLETON SYSTEM SETTINGS & VIRTUAL CLOCK)
-- ============================================================================

INSERT INTO public.system_settings (singleton_guard)
VALUES (true)
ON CONFLICT (singleton_guard) DO NOTHING;

INSERT INTO public.virtual_clock_state (singleton_guard, offset_ms, is_virtual)
VALUES (true, 0, false)
ON CONFLICT (singleton_guard) DO NOTHING;

-- ============================================================================
-- 7. SUPABASE REALTIME PUBLICATION (LIVE QUEUE, PHONE PHOTO SYNC, BELL ALERTS)
-- ============================================================================

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'queue_tickets') THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.queue_tickets;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'pending_photos') THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.pending_photos;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'notifications') THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
    END IF;
  END IF;
END;
$$;

-- ============================================================================
-- 8. ROW-LEVEL SECURITY (RLS) HELPERS & POLICIES (ALL 31 TABLES)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.current_account_role()
RETURNS public.account_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.accounts WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.current_account_status()
RETURNS public.account_status
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT status FROM public.accounts WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.is_active_role(p_role public.account_role)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.accounts
    WHERE id = auth.uid() AND role = p_role AND status = 'ACTIVE'
  );
$$;

-- Enable RLS across all 31 tables
ALTER TABLE public.accounts                    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campus_user_profiles        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_profiles              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_strikes                ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.weekly_rosters              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booth_slots                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.slot_drop_requests          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.priority_bookings           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.declared_booking_items      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guest_sessions              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.queue_tickets               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pending_photos              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.authorized_recyclers        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recycling_batches           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.electronic_recycle_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ewaste_items                ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.item_repair_tracks          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.item_material_breakdowns    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.non_ewaste_rejections       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.handovers                   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.handover_items              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reward_catalog_items        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.voucher_redemptions         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_point_transactions     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_payouts               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_ops_ledger_entries    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs                  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_settings             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_exports              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.virtual_clock_state         ENABLE ROW LEVEL SECURITY;

-- Module 1: accounts
CREATE POLICY accounts_select ON public.accounts FOR SELECT TO authenticated
  USING (
    id = auth.uid()
    OR public.is_active_role('ADMIN')
    OR (public.is_active_role('COLLECTOR') AND role = 'CAMPUS_USER')
  );

CREATE POLICY campus_user_profiles_select ON public.campus_user_profiles FOR SELECT TO authenticated
  USING (account_id = auth.uid() OR public.is_active_role('ADMIN'));

CREATE POLICY staff_profiles_select ON public.staff_profiles FOR SELECT TO authenticated
  USING (
    account_id = auth.uid()
    OR public.is_active_role('ADMIN')
  );

CREATE POLICY user_strikes_select ON public.user_strikes FOR SELECT TO authenticated
  USING (campus_user_id = auth.uid() OR public.is_active_role('ADMIN'));

-- Module 2: booking/queue
CREATE POLICY weekly_rosters_select ON public.weekly_rosters FOR SELECT TO authenticated
  USING (public.current_account_status() <> 'DEACTIVATED' AND public.current_account_status() <> 'BANNED');

CREATE POLICY booth_slots_select ON public.booth_slots FOR SELECT TO anon, authenticated
  USING (
    auth.role() = 'anon'
    OR (public.current_account_status() <> 'DEACTIVATED' AND public.current_account_status() <> 'BANNED')
  );

CREATE POLICY slot_drop_requests_select ON public.slot_drop_requests FOR SELECT TO authenticated
  USING (
    public.is_active_role('ADMIN')
    OR (public.is_active_role('COLLECTOR') AND requester_collector_id = auth.uid())
  );

CREATE POLICY priority_bookings_select ON public.priority_bookings FOR SELECT TO authenticated
  USING (
    campus_user_id = auth.uid()
    OR public.is_active_role('ADMIN')
    OR public.is_active_role('COLLECTOR')
  );

CREATE POLICY declared_booking_items_select ON public.declared_booking_items FOR SELECT TO authenticated
  USING (
    public.is_active_role('ADMIN')
    OR public.is_active_role('COLLECTOR')
    OR EXISTS (
      SELECT 1 FROM public.priority_bookings pb
      WHERE pb.id = declared_booking_items.priority_booking_id
        AND pb.campus_user_id = auth.uid()
    )
  );

CREATE POLICY guest_sessions_select ON public.guest_sessions FOR SELECT TO authenticated
  USING (public.is_active_role('ADMIN') OR public.is_active_role('COLLECTOR'));

CREATE POLICY queue_tickets_select ON public.queue_tickets FOR SELECT TO anon, authenticated
  USING (
    public.is_active_role('ADMIN')
    OR public.is_active_role('COLLECTOR')
    OR campus_user_id = auth.uid()
    OR (auth.role() = 'anon' AND queue_type = 'NORMAL_GUEST')
  );

-- Module 3: items/handover/batch (STRICT PRIVACY: zero Campus User access to recyclers/batches/E-Receipts)
CREATE POLICY pending_photos_collector_all ON public.pending_photos FOR ALL TO authenticated
  USING (public.is_active_role('COLLECTOR') AND collector_id = auth.uid())
  WITH CHECK (public.is_active_role('COLLECTOR') AND collector_id = auth.uid());

CREATE POLICY authorized_recyclers_select ON public.authorized_recyclers FOR SELECT TO authenticated
  USING (public.is_active_role('ADMIN') OR (public.is_active_role('TECHNICIAN') AND is_active = true));

CREATE POLICY recycling_batches_select ON public.recycling_batches FOR SELECT TO authenticated
  USING (
    public.is_active_role('ADMIN')
    OR (public.is_active_role('TECHNICIAN') AND tech_id = auth.uid())
  );

CREATE POLICY electronic_recycle_receipts_select ON public.electronic_recycle_receipts FOR SELECT TO authenticated
  USING (
    public.is_active_role('ADMIN')
    OR EXISTS (
      SELECT 1 FROM public.recycling_batches rb
      WHERE rb.id = electronic_recycle_receipts.batch_id
        AND rb.tech_id = auth.uid()
        AND public.is_active_role('TECHNICIAN')
    )
  );

-- Extended Technician SELECT policy: also permits viewing items in pending AWAITING Admin transfer handovers
CREATE POLICY ewaste_items_select ON public.ewaste_items FOR SELECT TO authenticated
  USING (
    donor_account_id = auth.uid()
    OR public.is_active_role('ADMIN')
    OR (public.is_active_role('COLLECTOR') AND collected_by_collector_id = auth.uid())
    OR (
      public.is_active_role('TECHNICIAN')
      AND (
        owner_tech_id = auth.uid()
        OR disposed_by_tech_id = auth.uid()
        OR EXISTS (
          SELECT 1
          FROM public.handover_items hi
          JOIN public.handovers h ON h.id = hi.handover_id
          WHERE hi.ewaste_item_id = ewaste_items.id
            AND h.status = 'AWAITING'
            AND h.assigned_tech_id = auth.uid()
        )
      )
    )
  );

CREATE POLICY item_repair_tracks_select ON public.item_repair_tracks FOR SELECT TO authenticated
  USING (
    public.is_active_role('ADMIN')
    OR (
      public.is_active_role('TECHNICIAN')
      AND EXISTS (
        SELECT 1 FROM public.ewaste_items ei
        WHERE ei.id = item_repair_tracks.ewaste_item_id
          AND (
            ei.owner_tech_id = auth.uid()
            OR ei.disposed_by_tech_id = auth.uid()
            OR EXISTS (
              SELECT 1
              FROM public.handover_items hi
              JOIN public.handovers h ON h.id = hi.handover_id
              WHERE hi.ewaste_item_id = ei.id
                AND h.status = 'AWAITING'
                AND h.assigned_tech_id = auth.uid()
            )
          )
      )
    )
  );

CREATE POLICY item_material_breakdowns_select ON public.item_material_breakdowns FOR SELECT TO authenticated
  USING (
    public.is_active_role('ADMIN')
    OR (
      public.is_active_role('TECHNICIAN')
      AND EXISTS (
        SELECT 1 FROM public.ewaste_items ei
        WHERE ei.id = item_material_breakdowns.ewaste_item_id
          AND (
            ei.owner_tech_id = auth.uid()
            OR ei.disposed_by_tech_id = auth.uid()
            OR EXISTS (
              SELECT 1
              FROM public.handover_items hi
              JOIN public.handovers h ON h.id = hi.handover_id
              WHERE hi.ewaste_item_id = ei.id
                AND h.status = 'AWAITING'
                AND h.assigned_tech_id = auth.uid()
            )
          )
      )
    )
  );

CREATE POLICY non_ewaste_rejections_select ON public.non_ewaste_rejections FOR SELECT TO authenticated
  USING (
    donor_account_id = auth.uid()
    OR public.is_active_role('ADMIN')
    OR (public.is_active_role('COLLECTOR') AND collector_id = auth.uid())
  );

CREATE POLICY handovers_select ON public.handovers FOR SELECT TO authenticated
  USING (
    public.is_active_role('ADMIN')
    OR (public.is_active_role('COLLECTOR') AND collector_id = auth.uid())
    OR (public.is_active_role('TECHNICIAN') AND (assigned_tech_id = auth.uid() OR source_tech_id = auth.uid()))
  );

CREATE POLICY handover_items_select ON public.handover_items FOR SELECT TO authenticated
  USING (
    public.is_active_role('ADMIN')
    OR EXISTS (
      SELECT 1 FROM public.handovers h
      WHERE h.id = handover_items.handover_id
        AND (
          (public.is_active_role('COLLECTOR') AND h.collector_id = auth.uid())
          OR (public.is_active_role('TECHNICIAN') AND (h.assigned_tech_id = auth.uid() OR h.source_tech_id = auth.uid()))
        )
    )
  );

-- Module 4: points/rewards
CREATE POLICY reward_catalog_items_select ON public.reward_catalog_items FOR SELECT TO authenticated
  USING (
    public.is_active_role('ADMIN')
    OR (public.current_account_role() = 'CAMPUS_USER' AND public.current_account_status() <> 'BANNED' AND is_active = true)
  );

CREATE POLICY voucher_redemptions_select ON public.voucher_redemptions FOR SELECT TO authenticated
  USING (campus_user_id = auth.uid() OR public.is_active_role('ADMIN'));

CREATE POLICY user_point_transactions_select ON public.user_point_transactions FOR SELECT TO authenticated
  USING (campus_user_id = auth.uid() OR public.is_active_role('ADMIN'));

-- DEACTIVATED Collectors & Technicians retain read access to their own ledger & payouts
CREATE POLICY staff_ops_ledger_select ON public.staff_ops_ledger_entries FOR SELECT TO authenticated
  USING (staff_account_id = auth.uid() OR public.is_active_role('ADMIN'));

CREATE POLICY staff_payouts_select ON public.staff_payouts FOR SELECT TO authenticated
  USING (staff_account_id = auth.uid() OR public.is_active_role('ADMIN'));

-- Module 5: audit, settings, reports & virtual clock
CREATE POLICY audit_logs_select ON public.audit_logs FOR SELECT TO authenticated
  USING (public.is_active_role('ADMIN'));

CREATE POLICY notifications_select ON public.notifications FOR SELECT TO authenticated
  USING (recipient_account_id = auth.uid());

CREATE POLICY notifications_mark_read ON public.notifications FOR UPDATE TO authenticated
  USING (recipient_account_id = auth.uid())
  WITH CHECK (recipient_account_id = auth.uid());

CREATE POLICY system_settings_select ON public.system_settings FOR SELECT TO authenticated
  USING (public.current_account_status() <> 'BANNED');

CREATE POLICY report_exports_select ON public.report_exports FOR SELECT TO authenticated
  USING (public.is_active_role('ADMIN'));

CREATE POLICY virtual_clock_state_select ON public.virtual_clock_state FOR SELECT TO anon, authenticated
  USING (true);

-- Explicit least-privilege role & column-level grants
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA public TO service_role;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.pending_photos TO authenticated;
GRANT SELECT ON public.booth_slots, public.queue_tickets, public.virtual_clock_state TO anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO service_role;

-- Column-level security hardening
REVOKE SELECT (passkey_hash) ON public.staff_profiles FROM anon, authenticated;
REVOKE UPDATE ON public.notifications FROM authenticated;
GRANT UPDATE (is_read, read_at) ON public.notifications TO authenticated;

-- Privacy-preserving Leaderboard RPC synchronized with public.app_now()
CREATE OR REPLACE FUNCTION public.get_eco_leaderboard(p_scope TEXT DEFAULT 'ALL_TIME')
RETURNS TABLE (
  rank BIGINT,
  account_id UUID,
  full_name VARCHAR(120),
  eco_points BIGINT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH scores AS (
    SELECT
      a.id AS account_id,
      a.full_name,
      CASE
        WHEN upper(p_scope) = 'THIS_MONTH' THEN COALESCE((
          SELECT SUM(upt.eco_points_delta)::BIGINT
          FROM public.user_point_transactions upt
          WHERE upt.campus_user_id = a.id
            AND upt.transaction_type = 'ECO_POINTS_AWARDED'
            AND upt.created_at >= (date_trunc('month', public.app_now() AT TIME ZONE 'Asia/Kuala_Lumpur') AT TIME ZONE 'Asia/Kuala_Lumpur')
        ), 0)
        ELSE cup.eco_points_total::BIGINT
      END AS eco_points
    FROM public.accounts a
    JOIN public.campus_user_profiles cup ON cup.account_id = a.id
    WHERE a.role = 'CAMPUS_USER'
      AND a.status <> 'BANNED'
  )
  SELECT
    DENSE_RANK() OVER (ORDER BY s.eco_points DESC) AS rank,
    s.account_id,
    s.full_name,
    s.eco_points
  FROM scores s
  ORDER BY s.eco_points DESC, s.full_name ASC;
$$;

GRANT EXECUTE ON FUNCTION public.get_eco_leaderboard(TEXT) TO authenticated;

COMMIT;
