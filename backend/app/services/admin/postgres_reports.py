"""PostgreSQL sources for D06 verification and atomic D07 report persistence."""
from functools import cached_property

from psycopg.types.json import Jsonb

from app.services.admin.errors import ApiError


class HistoryRows:
    def __init__(self, db, query):
        self.db = db
        self.query = query

    def matching(self):
        self.db.execute(self.query)
        for row in self.db:
            yield row.pop("key"), row


class Receipts:
    def __init__(self, db):
        db.execute("""
            SELECT id, batch_id::text AS batch_id, receipt_code, status_stamp,
                   generated_at, confirmed_at, recycler_code_snapshot, recycler_name_snapshot,
                   item_count_snapshot, total_weight_kg, total_metals_kg, total_plastics_kg,
                   total_pcb_kg, total_batteries_kg, total_other_kg
            FROM public.electronic_recycle_receipts
        """)
        # The schema guarantees one receipt per batch.
        self.rows = {row["batch_id"]: row for row in db}

    def matching(self, *, batch_id):
        row = self.rows.get(batch_id)
        return [(row["id"], row)] if row else []


class ReportWriter:
    def __init__(self, db):
        self.db = db

    def save(self, key, row):
        self.db.execute("""
            INSERT INTO public.report_exports
              (id,export_code,period_type,date_start,date_end,format,status,requested_by_admin_id,
               requester_name_snapshot,metrics_snapshot,created_at)
            VALUES (%(id)s,%(export_code)s,%(period_type)s,%(date_start)s,%(date_end)s,
                    %(format)s,%(status)s,%(requested_by_admin_id)s,%(requester_name_snapshot)s,
                    %(metrics_snapshot)s,%(created_at)s)
        """, {**row, "id":key, "metrics_snapshot":Jsonb(row["metrics_snapshot"])})
        if self.db.rowcount != 1:
            raise ApiError(502, "Report snapshot was not saved.")


class ExportTransaction:
    def __init__(self, db, accounts):
        self.db = db
        self.accounts = accounts
        self.instant = db.execute("SELECT public.app_now() AS instant").fetchone()["instant"]
        self.reports = ReportWriter(db)
        # JSONB snapshots use the serialized UUID as the internal batch_id.
        self.batches = HistoryRows(db, """
            SELECT id::text AS key, batch_code, recycler_id, item_snapshots, status,
                   submitted_at, confirmed_at FROM public.recycling_batches
        """)
        self.inventory = HistoryRows(db, """
            SELECT id AS key, item_code, batch_id::text AS batch_id, status, disposition,
                   disposed_at, actual_weight_kg, size_tier, category, is_hazardous
            FROM public.ewaste_items
        """)

    @cached_property
    def require_report_bounds(self):
        return self.db.execute("""
            SELECT bool_or(attnotnull) AS required FROM pg_catalog.pg_attribute
            WHERE attrelid='public.report_exports'::regclass AND NOT attisdropped
              AND attname IN ('date_start','date_end')
        """).fetchone()["required"]

    @cached_property
    def receipts(self):
        return Receipts(self.db)

    @cached_property
    def recyclers(self):
        self.db.execute("SELECT id, recycler_code FROM public.authorized_recyclers")
        return {row["recycler_code"]: row for row in self.db}

    def allocate_report_code(self):
        number = self.db.execute("SELECT nextval('public.seq_report_export_code') AS n").fetchone()["n"]
        # VARCHAR(12) allows RPT- plus eight digits. Never truncate a larger number.
        if number > 99999999:
            raise ApiError(502, "Report code range exhausted.")
        return f"RPT-{number:04d}"
