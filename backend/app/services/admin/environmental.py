"""Verified environmental history for Admin Dashboard and report snapshots."""
from calendar import monthrange
from collections import defaultdict
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from decimal import InvalidOperation
import re

from app.services.admin.calculations import co2_hundredths
from app.services.admin.errors import ApiError
from app.services.admin.moderation import MYT
from app.services.admin.recycling import MATERIALS, material_units, units, valid_time
from app.services.admin.storage import UnitOfWork

CATEGORIES = ('LAPTOP', 'PHONE_TABLET', 'BATTERY_POWERBANK', 'CHARGER_CABLE', 'AUDIO_ACCESSORY', 'PERIPHERAL', 'MONITOR', 'DESKTOP', 'EWASTE_METAL')
SIZES = ("SMALL", "MEDIUM", "LARGE")
MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split()


@dataclass(frozen=True)
class Record:
    disposed_at: datetime
    category: str
    size: str
    hazardous: bool
    weight: int
    outcome: str
    batch: str | None
    parts: tuple[int, ...]

    @property
    def day(self):
        return self.disposed_at.date()


def check(condition):
    if not condition:
        raise ValueError("Invalid history")


def instant(value):
    if isinstance(value, str):
        value = datetime.fromisoformat(value)
    check(valid_time(value))
    return value


def record(row, batch=None):
    disposed_at = instant(row["disposed_at"]).astimezone(MYT)
    weight = units(row["actual_weight_kg"])
    check(weight > 0 and row["size_tier"] in SIZES and type(row["is_hazardous"]) is bool)
    if batch is None:
        check(row["disposition"] in ("DIRECT_REUSE", "REPAIRED_TO_REUSE"))
        parts = ()
    else:
        check(row["disposition"] in ("DIRECT_RECYCLE", "BER_RECYCLE"))
        parts = tuple(material_units(row, row["materials"]))
    check(row["category"] in CATEGORIES)
    return Record(disposed_at, row["category"], row["size_tier"], row["is_hazardous"],
                  weight, row["disposition"], batch, parts)


def confirmed_records(tx, key, batch, members):
    code = batch["batch_code"]
    receipts = tx.receipts.matching(batch_id=key)
    check(len(receipts) == 1)
    receipt = receipts[0][1]
    check(receipt["receipt_code"] == "RCP-" + code and receipt["status_stamp"] == "CONFIRMED")
    submitted = instant(batch["submitted_at"])
    confirmed = instant(batch["confirmed_at"])
    check(instant(receipt["generated_at"]) == submitted <= confirmed)
    check(instant(receipt["confirmed_at"]) == confirmed)
    recycler = receipt["recycler_code_snapshot"]
    name = receipt["recycler_name_snapshot"]
    check(re.fullmatch(r"REC-[0-9]{3,}", recycler) and isinstance(name, str) and name.strip())
    directory = tx.recyclers.get(recycler)
    check(directory and directory["id"] == batch["recycler_id"] and directory["recycler_code"] == recycler)
    frozen = batch["item_snapshots"]
    check(isinstance(frozen, list) and frozen and type(receipt["item_count_snapshot"]) is int)
    check(len(frozen) == len(members) == receipt["item_count_snapshot"])
    check({s["item_code"] for s in frozen} == members)
    result = []
    for snap in frozen:
        check(snap["batch_id"] == key)
        item = record(snap, code)
        check(item.disposed_at <= submitted)
        result.append(item)
    check(sum(r.weight for r in result) == units(receipt["total_weight_kg"], total=True))
    for i, field in enumerate(MATERIALS):
        check(sum(r.parts[i] for r in result) == units(receipt["total_" + field], total=True))
    return result


def verified_history(tx: UnitOfWork):
    # Validate the complete history before applying any date filter.
    try:
        batches = dict(tx.batches.matching())
        members = defaultdict(set)
        seen_items = set()
        seen_batches = set()
        records = []
        for _, item in tx.inventory.matching():
            code = item["item_code"]
            check(re.fullmatch(r"APC-[0-9]{6,}", code) and code not in seen_items)
            seen_items.add(code)
            key = item.get("batch_id")
            if key is not None:
                status = batches[key]["status"]
                check(item["status"] == {"CONFIRMED":"RECYCLED", "PENDING_ADMIN":"AWAITING_BATCH"}[status])
                members[key].add(code)
            elif item["status"] == "REUSED":
                records.append(record(item))
            else:
                check(item["status"] != "RECYCLED")
        for key, batch in batches.items():
            code = batch["batch_code"]
            check(re.fullmatch(r"RB-[0-9]{3,}", code) and code not in seen_batches)
            seen_batches.add(code)
            if batch["status"] == "PENDING_ADMIN":
                # No pending weight is reportable, even if the submission looks complete.
                pending = batch["item_snapshots"]
                check(len(pending) == len(members[key]) and {s["item_code"] for s in pending} == members[key])
                continue
            check(batch["status"] == "CONFIRMED")
            records.extend(confirmed_records(tx, key, batch, members[key]))
        return [r for r in records if r.disposed_at <= tx.instant]
    except (ApiError, InvalidOperation, KeyError, TypeError, ValueError, OverflowError) as exc:
        raise ApiError(502, "Environmental history could not be verified.") from exc


def aggregate(rows):
    groups = defaultdict(list)
    parts = [0] * len(MATERIALS)
    total = reused = hazardous = 0
    for row in rows:
        total += row.weight
        hazardous += int(row.hazardous)
        for group in (row.category, row.size, "RECYCLED" if row.batch else "REUSED", row.outcome):
            groups[group].append(row.weight)
        if row.batch:
            for i, amount in enumerate(row.parts):
                parts[i] += amount
        else:
            reused += row.weight

    def impact(group):
        return dict(count=len(groups[group]), kg=sum(groups[group])/100)

    return dict(totalItems=len(rows), totalKg=total/100, hazardousCount=hazardous,
                co2Kg=co2_hundredths(total)/100,
                reusedKgPercent=reused*100/total if total else 0,
                recycledKgPercent=(total-reused)*100/total if total else 0,
                REUSED=dict(**impact("REUSED"), directReuse=impact("DIRECT_REUSE"),
                            repaired=impact("REPAIRED_TO_REUSE")),
                RECYCLED=impact("RECYCLED"),
                categories={key:impact(key) for key in CATEGORIES},
                sizes={key:impact(key) for key in SIZES},
                materials={k.replace("_kg","Kg"):v/100 for k,v in zip(MATERIALS,parts)})


def myt_window(first, last):
    try:
        start, end = date.fromisoformat(first), date.fromisoformat(last)
        if start.isoformat() != first or end.isoformat() != last or start > end:
            raise ValueError
        return start, end
    except (TypeError, ValueError) as exc:
        raise ApiError(422, "Expected ordered YYYY-MM-DD dates in MYT.") from exc


def environmental_report(tx, first=None, last=None):
    window = None if first is None and last is None else myt_window(first, last)
    rows = verified_history(tx)
    if window:
        rows = [r for r in rows if window[0] <= r.day <= window[1]]
    return aggregate(rows)



def display(day):
    return f"{day.day:02} {MONTHS[day.month-1]} {day.year:04}"


def trend(rows, period, start, end):
    buckets = []

    def add(key, label, text, low, high):
        weights = [r.weight for r in rows if low <= r.day <= high]
        total = sum(weights)
        buckets.append(dict(key=key, label=label, range=text, items=len(weights),
                            kg=total/100, co2=co2_hundredths(total)/100))

    if not rows and period == "All-Time":
        return [dict(key="empty", label="All-Time", range="No finalized records",
                     kg=0, co2=0, items=0)], "All finalized records (MYT)"
    span = (end-start).days + 1
    months = (end.year-start.year)*12 + end.month-start.month + 1
    if period == "Monthly":
        for i, day in enumerate((1, 8, 15, 22), 1):
            last = day+6 if i < 4 else end.day
            add(f"{start:%Y-%m}-W{i}", f"W{i}", f"{day:02}–{last:02} {display(start)[3:]}",
                start.replace(day=day), start.replace(day=last))
        label = "Weekly breakdown (4 intervals, MYT)"
    elif period == "Custom" and span <= 14:
        for offset in range(span):
            day = start + timedelta(days=offset)
            add(day.isoformat(), display(day)[:6], display(day), day, day)
        label = f"Daily breakdown ({span} day{'s' if span != 1 else ''}, MYT)"
    elif period == "Custom" and span <= 62:
        for i, offset in enumerate(range(0, span, 7), 1):
            low = start + timedelta(days=offset)
            high = start + timedelta(days=min(span-1, offset+6))
            prefix = display(low)[:2 if low.month == high.month else 6]
            add(f"{low}_{high}", f"W{i}", f"{prefix}–{display(high)}", low, high)
        label = f"Weekly breakdown ({len(buckets)} intervals, MYT)"
    elif period == "All-Time" and months > 12:
        for year in range(start.year, end.year+1):
            add(str(year), str(year), str(year), date(year,1,1), date(year,12,31))
        label = "Yearly breakdown (aggregated across full data span, MYT)"
    else:
        for i in range(months):
            offset, month = divmod(start.month-1+i, 12)
            low = date(start.year+offset, month+1, 1)
            high = low.replace(day=monthrange(low.year, low.month)[1])
            text = display(low)[3:]
            add(low.isoformat()[:7], MONTHS[month] if period == "Yearly" else text, text, low, high)
        label = ("Monthly breakdown (12 calendar months, MYT)" if period == "Yearly" else
                 f"Monthly breakdown ({months} month{'s' if months != 1 else ''}, MYT)")
    return buckets, label


def report_snapshot(tx, period, first=None, last=None, *, include_bounds=False):
    """Derive All-Time bounds and calculate metrics from the same history."""
    if period not in ("Monthly", "Yearly", "Custom", "All-Time"):
        raise ApiError(422, "Unsupported report period.")
    if period == "All-Time":
        rows = verified_history(tx)
        days = [r.day for r in rows]
        start, end = (min(days), max(days)) if days else (None, None)
    else:
        start, end = myt_window(first, last)
        if period == "Monthly" and (start.day != 1 or end != start.replace(day=monthrange(start.year,start.month)[1])):
            raise ApiError(422, "Expected a calendar month.")
        if period == "Yearly" and (start != date(start.year,1,1) or end != date(start.year,12,31)):
            raise ApiError(422, "Expected a calendar year.")
        if period == "Custom" and (end-start).days >= 366:
            raise ApiError(422, "Custom ranges cannot exceed 366 days.")
        rows = [r for r in verified_history(tx) if start <= r.day <= end]
    buckets, label = trend(rows, period, start, end)
    result = dict(report=aggregate(rows), confirmedBatchesCount=len({r.batch for r in rows if r.batch}),
                dateDisplay=f"{display(start)} – {display(end)}" if start else "No finalized records",
                trend=buckets, trendGranularityLabel=label)
    return (result, start, end) if include_bounds else result
