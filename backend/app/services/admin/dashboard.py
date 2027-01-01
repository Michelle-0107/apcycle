"""Admin projection for the shared dashboard. Operations filters and CSV live in React."""
from base64 import b64encode
from collections import defaultdict
from datetime import datetime, time, timedelta
from decimal import Decimal
from io import BytesIO
import re

from PIL import Image

from app.services.admin.errors import ApiError
from app.services.admin.environmental import environmental_report
from app.services.admin.moderation import MYT
from app.services.admin.notifications import LIVE_EVENTS, admin_metadata
from app.services.admin.recycling import MATERIALS, review_fields
from app.services.admin.settings import project_settings

UUID_TEXT = re.compile(r"(?i)\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\b")


def number(value):
    return None if value is None else float(value)


def materials(row, prefix=""):
    if not row:
        return None
    return {**{k.replace("_kg", "Kg"): float(row[prefix+k]) for k in MATERIALS},
            "otherNote": row.get("other_note")}


def device(row):
    return dict(category=row["category"], sizeTier=row["size_tier"],
                model=row.get("model_description", ""))


class Dashboard:
    def __init__(self, tx, images):
        self.tx = tx
        self.images = images
        self.cache = {}
        self.accounts = dict(tx.accounts.matching())
        self.slots = dict(tx.roster.matching())
        self.no_shows = {(row["booth_slot_id"], row["staff_account_id"])
                         for _, row in tx.ledger.matching(entry_type="NO_SHOW_PENALTY")}
        self.tickets = dict(tx.tickets.matching())
        self.bookings = dict(tx.bookings.matching())
        self.items = dict(tx.inventory.matching())
        self.links = defaultdict(list)
        self.members = defaultdict(list)
        for _, link in tx.handover_items.matching():
            hid, iid = link["handover_id"], link["ewaste_item_id"]
            self.links[hid].append(self.items[iid]["item_code"])
            self.members[iid].append(tx.handovers.get(hid))

    def read(self, key):
        # Pin the exact bytes verified by C06 until this response has been built.
        if key not in self.cache:
            if not self.images:
                raise ApiError(502, "Image service unavailable.")
            try:
                self.cache[key] = self.images.read(key)
            except (OSError, KeyError) as exc:
                raise ApiError(502, "Image unavailable.") from exc
        return self.cache[key]

    def photo(self, key):
        if not key:
            return ""
        data = self.read(key)
        if not 0 < len(data) < 500000:
            raise ApiError(409, "Invalid image.")
        with Image.open(BytesIO(data), formats=("JPEG", "PNG", "WEBP")) as image:
            if max(image.size) > 1600:
                raise ApiError(409, "Invalid image.")
            image.load()
            return f"data:image/{image.format.lower()};base64," + b64encode(data).decode()

    def account_id(self, key):
        return self.accounts[key]["account_code"] if key is not None else None

    def account(self, key, row):
        campus = row["role"] == "CAMPUS_USER"
        p = (self.tx.campus if campus else self.tx.staff).get(key) or {}
        code = self.account_id(key)
        strikes = []
        for sid, strike in self.tx.strikes.matching(campus_user_id=key):
            ref = self.bookings.get(strike.get("priority_booking_id"), {}).get("booking_code")
            if not ref and strike.get("queue_ticket_id"):
                ref = str(strike["queue_ticket_id"])
            strikes.append(dict(id=str(sid), at=strike["issued_at"], reason=strike["reason"],
                                active=strike.get("expired_at") is None, **({"ref": ref} if ref else {})))
        return dict(id=code, accountCode=code, role=row["role"], status=row["status"],
                    name=row["full_name"], email=row["email"], createdAt=row["created_at"],
                    verified=row.get("verified", row["status"] != "INVITED"),
                    strikeCount=p.get("strike_count", 0) if campus else None,
                    strikes=sorted(strikes, key=lambda s:s["at"], reverse=True),
                    strikesPaused=row["status"]=="SUSPENDED", strikesExpireAt=p.get("strikes_expire_at"),
                    depositStakePts=p.get("deposit_stake_pts") if row["role"]=="COLLECTOR" else None,
                    opsPointsBalance=float(p.get("ops_points_balance") or 0) if row["role"] in ("COLLECTOR","TECHNICIAN") else 0,
                    ecoPoints=p.get("eco_points_total", 0), rewardPoints=p.get("reward_points_balance", 0))

    def slot(self, key, row):
        week = self.tx.weeks.get(row["weekly_roster_id"])
        start = datetime.combine(week["week_start_date"], time.min, MYT)
        owner = row.get("collector_id")
        used = sum(b["booth_slot_id"] == key and b["status"] != "CANCELLED" for b in self.bookings.values())
        drops = self.tx.drops.matching(booth_slot_id=key, status="PENDING")
        result = dict(id=row["slot_code"], week=start, start=row["starts_at"], status=row["status"],
                      handoverRevision=row.get("handover_revision", 0), collectorId=self.account_id(owner),
                      availablePlaces=max(0,5-used), emergencyReady=key in self.tx.emergency_ready,
                      missed=(key, owner) in self.no_shows)
        if owner:
            result["collectorName"] = self.accounts[owner]["full_name"]
        if drops:
            result["dropReason"] = drops[0][1]["reason"]
        if week.get("empty_slots_at_lock") is not None:
            result["emptySlotsAtLock"] = week["empty_slots_at_lock"]
        return result

    def booking(self, key, row):
        items = []
        for did, d in self.tx.declarations.matching(priority_booking_id=key):
            item = dict(**device(d), id=d["declared_code"], status=d["status"])
            for repo, field, code in [(self.tx.inventory,"itemId","item_code"),
                                      (self.tx.rejections,"rejectionId","rejection_code")]:
                for _, target in repo.matching(declared_item_id=did):
                    item[field] = target[code]
            items.append(item)
        return dict(id=row["booking_code"], slotId=self.slots[row["booth_slot_id"]]["slot_code"],
                    number=row["priority_ticket_code"], visitor=self.account_id(row["campus_user_id"]),
                    status=row["status"], items=items)

    def ticket(self, key, row):
        user = self.account_id(row.get("campus_user_id"))
        code = row["ticket_code"]
        resumed = row.get("skip_lock_resumed_at")
        left = max(0, 60000-row.get("skip_lock_accumulated_ms",0))
        booking = self.bookings.get(row.get("priority_booking_id"))
        return dict(id=str(key), ticketCode=code, number=code,
                    slotId=self.slots[row["booth_slot_id"]]["slot_code"], visitor=user or "Guest",
                    donorUserId=user, visitorType=row["queue_type"],
                    entrySource=row.get("entry_source","UNKNOWN"), status=row["status"],
                    skips=row.get("skip_count",0), deadline=int(resumed.timestamp()*1000)+left if resumed else None,
                    remaining=left, override=row.get("is_direct_walk_in",False) and not booking,
                    **({"bookingId":booking["booking_code"]} if booking else {}))

    def rejection(self, row):
        key = row["queue_ticket_id"]
        ticket = self.tickets[key]
        return dict(id=row["rejection_code"], ticketId=str(key),
                    visitorType=ticket["queue_type"], entrySource=ticket.get("entry_source","UNKNOWN"),
                    collectorId=self.account_id(row["collector_id"]), donorUserId=self.account_id(row.get("donor_account_id")),
                    createdAt=row["rejected_at"], reason=row["rejection_reason"],
                    notes=row["notes"], photo=self.photo(row["photo_key"]))


    def handover(self, key, row):
        tech = self.account_id(row["assigned_tech_id"])
        items = sorted(self.links[key])
        result = dict(id=row["handover_code"], origin=row["origin"], assignedTechId=tech,
                      assignedTechAccountCode=tech, collectorId=None, slotId=None, items=items,
                      itemCount=len(items), status=row["status"], submittedAt=row["submitted_at"],
                      confirmedAt=row.get("confirmed_at"))
        if row["origin"]=="ADMIN_REASSIGN":
            source = row["source_tech_id"]
            result.update(sourceAccountCode=self.account_id(source),
                          sourceDisplayName=self.accounts[source]["full_name"],
                          reassignmentReason=row["reassignment_reason"])
        else:
            collector = self.account_id(row["collector_id"])
            result.update(collectorId=collector, collectorAccountCode=collector,
                          slotId=self.slots[row["booth_slot_id"]]["slot_code"])
        return result

    def item(self, key, row, frozen=False):
        tracks = row["tracks"] if frozen else [r for _,r in self.tx.repair_tracks.matching(ewaste_item_id=key)]
        parts = row["materials"] if frozen else self.tx.materials.get(key)
        batch = self.tx.batches.get(row.get("batch_id"))
        # Frozen batch evidence must not expose a live queue identifier.
        visits = None if frozen else row.get("queue_ticket_id")
        links = [h for h in self.members[key] if h["origin"]=="COLLECTOR" and h["status"]!="CANCELLED"]
        handover = max(links, key=lambda h:(h["status"]=="AWAITING",h["submitted_at"]), default={})
        points = [p for _,p in self.tx.points.matching(ewaste_item_id=key)]
        ops = [p for _,p in self.tx.ledger.matching(ewaste_item_id=key, entry_type="TECH_DISPOSITION_REWARD")]
        met = row.get("sla_met")
        return dict(**device(row), id=row["item_code"], status=row["status"],
                    donorUserId=self.account_id(row.get("donor_account_id")),
                    collectorId=self.account_id(row.get("collected_by_collector_id")),
                    ticketId=str(visits) if visits else "", createdAt=row.get("collected_at",row.get("disposed_at")),
                    photo=self.photo(row.get("intake_photo_key")), isHazardous=row["is_hazardous"],
                    handoverId=handover.get("handover_code"), ownerTechId=self.account_id(row.get("owner_tech_id")),
                    initialWeightKg=number(row.get("initial_weight_kg")), actualWeightKg=number(row.get("actual_weight_kg")),
                    slaDueAt=row.get("sla_due_at"), dataWipeStatus=row["data_wipe_status"],
                    tracks=[t["track"] for t in tracks], batchId=batch["batch_code"] if batch else None,
                    materials=materials(parts), activeRepairTrack=next((t["track"] for t in tracks if t["status"]=="ACTIVE"),None),
                    outcome=row.get("disposition"), slaEvaluated=row.get("sla_evaluated",False),
                    slaOutcome=None if met is None else ("ON_TIME" if met else "OVERDUE"),
                    disposedAt=row.get("disposed_at"), settledEcoPoints=sum(p["eco_points_delta"] for p in points),
                    settledRewardPoints=sum(p["reward_points_delta"] for p in points),
                    settledOpsPoints=float(sum((Decimal(str(p["amount"])) for p in ops), Decimal(0))))

    def batch(self, key, row):
        if row["status"] == "PENDING_ADMIN":
            review_fields(self.tx, key, self)
        receipts = self.tx.receipts.matching(batch_id=key)
        if len(receipts)!=1 or receipts[0][1]["status_stamp"]!=row["status"]:
            raise ApiError(409,"Inconsistent receipt.")
        receipt = receipts[0][1]
        linked = {i["item_code"]:k for k,i in self.items.items() if i.get("batch_id")==key}
        codes = [s["item_code"] for s in row["item_snapshots"]]
        if set(codes)!=set(linked) or len(codes)!=len(linked):
            raise ApiError(409,"Inconsistent batch membership.")
        recycler = receipt["recycler_code_snapshot"]
        return dict(id=row["batch_code"], version=row["version"], techId=self.account_id(row["tech_id"]),
                    items=codes, submittedAt=row["submitted_at"], confirmedAt=row.get("confirmed_at"),
                    recyclerId=recycler, recyclerSnapshot=dict(id=recycler,name=receipt["recycler_name_snapshot"]),
                    itemSnapshots=[self.item(linked[s["item_code"]],s,True) for s in row["item_snapshots"]],
                    materialsTotal=materials(receipt,"total_"), totalWeightKg=float(receipt["total_weight_kg"]),
                    handoverPhoto=self.photo(row["handover_photo_key"]), status=row["status"],
                    receipt=dict(id=receipt["receipt_code"],stamp=receipt["status_stamp"],createdAt=receipt["generated_at"]))

    def audit(self):
        refs = {"ACCOUNT": (self.tx.accounts,"account_code"), "BOOTH_SLOT":(self.tx.roster,"slot_code"),
                "HANDOVER":(self.tx.handovers,"handover_code"), "EWASTE_ITEM":(self.tx.inventory,"item_code"),
                "RECYCLING_BATCH":(self.tx.batches,"batch_code"),"REWARD":(self.tx.rewards,"reward_code"),
                "QUEUE_TICKET":(self.tx.tickets,"ticket_code"), "PRIORITY_BOOKING":(self.tx.bookings,"booking_code")}
        logs = []
        for n, event in enumerate(self.tx.audit,1):
            kind, target = event["target_entity_type"], event["target_entity_id"]
            ref = event.get("target_record_code")
            if not ref and kind in refs:
                repo, field = refs[kind]
                ref = (repo.get(target) or {}).get(field)
            actor = self.account_id(event.get("actor_account_id")) or "SYSTEM"
            before, after = event.get("before_data") or {}, event.get("after_data") or {}
            detail = [event["reason"]] if event.get("reason") else []
            for field in ("status","full_name","deposit_stake_pts","version","assignedTechAccountCode",
                          "sourceAccountCode","handover_code","receipt_code","item_count_snapshot","is_active"):
                if field in after and before.get(field)!=after[field]:
                    old = str(before[field])+" → " if field in before else ""
                    detail.append(f"{field} {old}{after[field]}")
            log = dict(id=event.get("log_code") or f"LOG-{n:04d}", at=event["created_at"], actor=actor,
                       action=event["event_type"], ref=UUID_TEXT.sub("[internal]",ref or kind),
                       detail=UUID_TEXT.sub("[internal]", " · ".join(detail) or kind))
            if kind=="ACCOUNT" and target in self.accounts:
                log["beneficiary"] = self.account_id(target)
            logs.append(log)
        return sorted(logs,key=lambda r:(r["at"],r["id"]),reverse=True)

    def ledger(self, key, row):
        debit, credit = row["debit_account"], row["credit_account"]
        ref = (self.items.get(row.get("ewaste_item_id"),{}).get("item_code") or
               self.slots.get(row.get("booth_slot_id"),{}).get("slot_code"))
        return dict(id=str(key),userId=self.account_id(row["staff_account_id"]),
                    type=row["entry_type"],
                    dimension="COLLECTOR_DEPOSIT_STAKE" if "COLLECTOR_DEPOSIT_STAKE" in (credit,debit) else "STAFF_OPS_POINTS",
                    debitAccount=debit,creditAccount=credit,amount=float(row["amount"]),note=row.get("note") or "",
                    at=row["created_at"], **({"ref":ref} if ref else {}))

    def notifications(self, actor):
        rows = []
        for key,n in self.tx.notifications.matching(recipient_account_id=actor):
            kind = n["notification_type"]
            if kind in LIVE_EVENTS:
                continue
            rows.append(dict(id=str(key),userId=self.account_id(actor),kind=kind,
                             title=n["title"],message=n["message"],read=n["is_read"],at=n["created_at"],
                             **admin_metadata(n)))
        return sorted(rows,key=lambda r:r["at"],reverse=True)

    def booth(self):
        now = self.tx.instant
        live = [s for s in self.slots.values() if s["status"] in ("OPEN","PAUSED")]
        if len(live)>1:
            raise ApiError(409,"Multiple live booths.")
        slot = live[0] if live else {}
        end = slot.get("ends_at") if slot else None
        opened = slot.get("status")=="OPEN" and slot["starts_at"]<=now<end
        expiry = now + timedelta(seconds=45-int(now.timestamp())%45, microseconds=-now.microsecond)
        return dict(serverTime=now,slotId=slot.get("slot_code"),status=slot.get("status","CLOSED"),
                    checkInOpen=opened,checkInUntil=end,codeExpiresAt=min(end,expiry) if opened else None)

    def build(self, actor):
        tx = self.tx
        accounts = {k:self.account(k,a) for k,a in self.accounts.items()}
        if len({a["id"] for a in accounts.values()}) != len(accounts):
            raise ApiError(409,"Ambiguous account code.")
        return dict(serverTime=tx.instant,report=environmental_report(tx),
                    booth=self.booth(),me=accounts[actor],accounts=list(accounts.values()),
                    settings=project_settings(tx),code="",leaderboard=[],notifications=self.notifications(actor),
                    slots=[self.slot(k,r) for k,r in sorted(self.slots.items(),key=lambda p:p[1]["starts_at"])],
                    tickets=[self.ticket(k,r) for k,r in sorted(self.tickets.items(),
                             key=lambda p:(p[1]["booth_slot_id"],p[1].get("queue_position") or 0))],
                    bookings=[self.booking(k,r) for k,r in self.bookings.items()],
                    handovers=[self.handover(k,r) for k,r in tx.handovers.matching()],
                    batches=[self.batch(k,r) for k,r in tx.batches.matching()],
                    items=[self.item(k,r) for k,r in self.items.items()],
                    rejections=[self.rejection(r) for _,r in tx.rejections.matching()],auditLogs=self.audit(),
                    opsLedger=[self.ledger(k,r) for k,r in tx.ledger.matching()],
                    payouts=[dict(id=r["payout_code"],userId=self.account_id(r["staff_account_id"]),
                                  amount=float(r["points_redeemed"]),status=r["status"],at=r["paid_at"])
                             for _,r in tx.payouts.matching()],
                    rewards=[dict(id=r["reward_code"],name=r["name"],version=r["version"],stock=r["stock_quantity"],
                                  cost=r["points_cost"],category=r["category"],
                                  validityDays=r["valid_days"],isActive=r["is_active"]) for _,r in tx.rewards.matching()],
                    vouchers=[dict(id=r["voucher_code"],code=r["voucher_code"],name=r["reward_name_snapshot"],
                                   category=r["reward_category_snapshot"],
                                   cost=r["points_spent_snapshot"],status=r["status"],redeemedAt=r["redeemed_at"],
                                   expiresAt=r["expires_at"],userId=self.account_id(r["campus_user_id"]),
                                   rewardId=tx.rewards.get(r["reward_item_id"])["reward_code"])
                              for _,r in tx.vouchers.matching()])


def admin_dashboard(tx, actor, images):
    try:
        return Dashboard(tx,images).build(actor)
    except (KeyError,TypeError,ValueError,OSError,Image.DecompressionBombError) as exc:
        raise ApiError(409,"Inconsistent dashboard snapshot.") from exc
