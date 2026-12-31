"""D07/D08: immutable PDF report records. React prints the saved snapshot."""
from app.schemas.admin import CreateReportExport, Requester, ReportSnapshot, ReportExportRecord
from datetime import date, UTC
from uuid import uuid4


from app.services.admin.environmental import display, myt_window, report_snapshot
from app.services.admin.errors import ApiError
from app.services.admin.moderation import MYT
from app.services.admin.storage import UnitOfWork

DISPLAY_PERIOD = {"MONTHLY":"Monthly", "YEARLY":"Yearly", "CUSTOM":"Custom", "ALL_TIME":"All-Time"}


def period_label(period: str, start: date, end: date):
    if period == "Yearly":
        return f"Yearly ({start.year})"
    if period == "Monthly":
        return f"Monthly ({display(start)[3:]})"
    if period == "Custom":
        return f"Custom ({display(start)[:6]}–{display(end)})"
    years = str(start.year) if start.year == end.year else f"{start.year}–{end.year}"
    return f"All-Time ({years})"


def create_export(tx: UnitOfWork, actor: str, body: CreateReportExport):
    all_time = body.period == "ALL_TIME"
    period = DISPLAY_PERIOD[body.period]
    if all_time and (body.dateStart is not None or body.dateEnd is not None):
        raise ApiError(422, "ALL_TIME requires two null dates.")
    if not all_time:
        start, end = myt_window(body.dateStart, body.dateEnd)
        if body.period == "CUSTOM" and end > tx.instant.astimezone(MYT).date():
            raise ApiError(422, "Custom end date cannot be after today in MYT.")
    snapshot, start, end = report_snapshot(tx, period, body.dateStart, body.dateEnd, include_bounds=True)
    account = tx.accounts.get(actor)
    public = tx.allocate_report_code()
    record = ReportExportRecord(
        **body.model_dump(), id=public, format="PDF", status="COMPLETED",
        periodLabel=period_label(period, start, end) if start else "All-Time (No finalized records)", generatedAt=tx.instant.astimezone(UTC),
        requestedBy=Requester(id=account["account_code"], name=account["full_name"]),
        snapshot=ReportSnapshot(**snapshot),
    )
    key = str(uuid4())
    if all_time:
        # SQL v2 stores effective bounds. The public request and frozen JSON keep null dates.
        if not getattr(tx, "require_report_bounds", False):
            start = end = None
        elif start is None:
            start = end = tx.instant.astimezone(MYT).date()
    tx.reports.save(key, dict(
        id=key, export_code=public, period_type=body.period,
        date_start=start, date_end=end,
        format="PDF", status="COMPLETED", requested_by_admin_id=actor,
        requester_name_snapshot=record.requestedBy.name,
        metrics_snapshot=record.model_dump(mode="json"), created_at=tx.instant,
    ))
    return record


def dates_match(record, row):
    start, end = row["date_start"], row["date_end"]
    if record.period != "ALL_TIME":
        return bool(start and end and record.dateStart == start.isoformat()
                    and record.dateEnd == end.isoformat())
    if record.dateStart is not None or record.dateEnd is not None:
        return False
    if start is None or end is None:
        return start is end is None
    if record.snapshot.dateDisplay == "No finalized records":
        return start == end == record.generatedAt.astimezone(MYT).date()
    return start <= end and record.snapshot.dateDisplay == f"{display(start)} \u2013 {display(end)}"


def list_exports(tx: UnitOfWork):
    # Read only frozen data. Never rebuild history from current settings or accounts.
    result = []
    for row in tx.report_history():
        record = ReportExportRecord.model_validate(row["metrics_snapshot"])
        if (record.id != row["export_code"] or record.period != row["period_type"]
                or record.generatedAt != row["created_at"]
                or record.requestedBy.name != row["requester_name_snapshot"]
                or not dates_match(record, row)):
            raise ValueError("Inconsistent report snapshot")
        result.append(record)
    return result
