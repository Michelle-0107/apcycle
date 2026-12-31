-- REVIEW ONLY. SQL v2, supersedes the RB-only proposal. Run as owner in a
-- maintenance window with all writers (including direct nextval users) stopped.
-- Rehearse on a clone first. No rows are rewritten, no sequence moves backwards.
-- A failure rolls back all DDL and RESTARTs. After commit, never restore LPAD
-- defaults on a populated system. Keep the previous schema for comparison.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = pg_catalog;

DO $review$
DECLARE
    r record;
    width int;
    capacity bigint;
    high_water bigint;
    next_number bigint;
    prefix_sql text;
    mask text;
BEGIN
    FOR r IN SELECT * FROM (VALUES
        -- table, column, sequence, prefix, minimum digits, year, VARCHAR width
        ('accounts',              'account_code',  'seq_account_code',          'ACC-', 6, true,  16),
        ('booth_slots',           'slot_code',     'seq_booth_slot_code',       'SLT-', 4, false, 10),
        ('priority_bookings',     'booking_code',  'seq_priority_booking_code', 'BKG-', 3, true,  14),
        ('declared_booking_items','declared_code', 'seq_declared_item_code',    'DEC-', 3, false, 10),
        ('authorized_recyclers',  'recycler_code', 'seq_recycler_code',         'REC-', 3, false, 10),
        ('recycling_batches',     'batch_code',    'seq_batch_code',            'RB-',  3, false, 10),
        ('ewaste_items',          'item_code',     'seq_ewaste_item_code',      'APC-', 6, false, 12),
        ('non_ewaste_rejections', 'rejection_code','seq_rejection_code',        'REJ-', 4, false, 10),
        ('handovers',             'handover_code', 'seq_handover_code',         'HND-', 3, false, 10),
        ('reward_catalog_items',  'reward_code',   'seq_reward_code',           'RWD-', 4, false, 10),
        ('voucher_redemptions',   'voucher_code',  'seq_voucher_code',          'VCH-', 5, false, 12),
        ('staff_payouts',         'payout_code',   'seq_payout_code',           'PAY-', 4, false, 10),
        ('audit_logs',            'log_code',      'seq_audit_log_code',        'LOG-', 4, false, 12),
        ('report_exports',        'export_code',   'seq_report_export_code',    'RPT-', 4, false, 12)
    ) AS codes(tbl, col, seq, prefix, digits, yearly, expected_width)
    LOOP
        EXECUTE format('LOCK TABLE public.%I IN ACCESS EXCLUSIVE MODE', r.tbl);
        SELECT character_maximum_length INTO STRICT width
          FROM information_schema.columns
         WHERE table_schema='public' AND table_name=r.tbl AND column_name=r.col;
        IF width IS DISTINCT FROM r.expected_width OR NOT EXISTS (
            SELECT 1 FROM pg_sequences WHERE schemaname='public' AND sequencename=r.seq
                AND increment_by=1 AND min_value=1 AND NOT cycle AND cache_size=1
        ) THEN
            RAISE EXCEPTION 'Unexpected SQL v2 definition for %', r.tbl;
        END IF;

        -- Year labels follow app_now() in MYT. Sequences remain global across years.
        capacity := repeat('9', width - length(r.prefix) - CASE WHEN r.yearly THEN 5 ELSE 0 END)::bigint;
        EXECUTE format('SELECT coalesce(max(substring(%I from ''[0-9]+$'')::bigint),0) FROM public.%I',
                       r.col, r.tbl) INTO high_water;
        EXECUTE format('SELECT last_value + CASE WHEN is_called THEN 1 ELSE 0 END FROM public.%I',
                       r.seq) INTO next_number;
        IF high_water >= capacity OR next_number > capacity THEN
            RAISE EXCEPTION 'Capacity exhausted for %, review column and all consumers', r.seq;
        END IF;
        IF next_number <= high_water THEN
            EXECUTE format('ALTER SEQUENCE public.%I RESTART WITH %s', r.seq, high_water + 1);
        END IF;

        prefix_sql := quote_literal(r.prefix);
        IF r.yearly THEN
            prefix_sql := prefix_sql || $year$ || to_char(public.app_now() AT TIME ZONE 'Asia/Kuala_Lumpur', 'YYYY') || '-'$year$;
        END IF;
        -- One nextval per row. FM suppresses blanks, 0 pads only the minimum.
        -- Cover all 19 positive bigint digits. VARCHAR rejects actual exhaustion
        -- rather than returning a truncated or wrapped identifier. Monitor capacity.
        mask := 'FM' || repeat('9', 19-r.digits) || repeat('0', r.digits);
        EXECUTE format('ALTER TABLE public.%I ALTER COLUMN %I SET DEFAULT (%s || to_char(nextval(%L::regclass), %L))',
                       r.tbl, r.col, prefix_sql, 'public.' || r.seq, mask);
    END LOOP;
END
$review$;
COMMIT;
-- Existing receipt trigger derives RCP-RB-... from batch_code. Ticket codes
-- are per-slot, not sequence defaults. Neither needs rewriting here.
