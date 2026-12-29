# APCycle v3 — Final Workflow & Functional Requirements

**Project:** Asia Pacific University (APU) Campus E-Waste Recycling System (**APCycle v3**)  
**Tech Stack:** Next.js / React + Supabase (PostgreSQL + Realtime) + Cloudflare R2  
**Timezone Standard:** Malaysia Time (**MYT / UTC+8**) — all timestamps are stored in the database with timezone (`TIMESTAMPTZ`)  
**Status:** Finalized & Teammate-Ready (Single Source of Truth for UI, Backend, and Database Design)

---

# Section 1: System Overview & Shared Global Rules

## 1.1 What APCycle v3 Does & Weekly Booth Schedule

**APCycle v3** is APU's campus e-waste collection, repair, and certified recycling platform. Students and campus staff drop off unwanted electronics at a campus booth, Collectors log and sort items into safe boxes, Technicians inspect, wipe data, repair for reuse, or sort materials for recycling, and Admins govern operations, confirm recycling batches, and track campus environmental impact.

| Schedule Dimension | Locked Rule |
| :--- | :--- |
| **Physical Booth** | **1 physical campus booth** (fixed venue: *Atrium Booth A · Level 3 Atrium*). |
| **Operating Days & Times** | **Fixed weekly schedule:** **Monday, Wednesday, and Friday**, with **2 two-hour slots per day** (**6 slots/week total**):<br>• **Morning Slot:** `09:00–11:00 MYT`<br>• **Afternoon Slot:** `15:00–17:00 MYT` |
| **Weekly Cycle (MYT)** | **Mon–Sat (Week Before):** Collectors claim slots or request drops → **Sat `23:59`:** System snapshots empty slots → **Sun `00:00`:** Weekly roster locks, unstaffed slots become `TEMPORARILY_CLOSED`, and Campus User pre-booking opens → **Mon–Fri (Active Week):** Booth operations & handovers → **Sun `23:59`:** Weekly Collector attendance evaluation. |

---

## 1.2 User Roles & Account Isolation

Staff accounts (`Admin`, `Collector`, `Technician`) are **strictly isolated** from donor accounts (`Campus User`). Staff accounts never have Campus User booking, recycling, rewards, or strike features (`strike_count` is always empty/`NULL`). Any staff member who wants to donate personal e-waste must register a separate Campus User account.

| Role | How Account Is Created | Main Responsibility | Can Recycle / Earn Eco-Points? | Has Strikes? |
| :--- | :--- | :--- | :---: | :---: |
| **Campus User** *(APU Student / Staff)* | Self-registers via Sign-Up page with APU email verification (24-hour link expiry) | Pre-book slots, join live queue, donate e-waste, track items, climb leaderboard, redeem digital vouchers | Yes | Yes (`0–5`) |
| **Anonymous Guest** | No account or login required | Walk-in drop-off only via Booth QR/code or Empty-Queue Direct Walk-In | No (`0` points, no item tracking) | No (5-min cooldown, server-enforced per guest session) |
| **Collector** | Admin-invited staff account (self-activates via 24-hour invite email) | Claim shifts, open booth, run live queue, intake/reject items, print item tags, hand over boxes to Technician | No (Staff-only) | No (uses Virtual Deposit Stake instead) |
| **Technician** | Admin-invited staff account (self-activates via 24-hour invite email) | Receive handovers, weigh items, wipe data, repair or sort into 5 materials, submit irreversible recycling batches | No (Staff-only) | No |
| **Admin** | Admin-invited / provisioned staff account | Invite/manage staff, oversee roster & emergency closures, reassign Tech items, confirm recycling batches, manage settings, vouchers & reports | No (Staff-only) | No |

**Locked Email Policy & Strict Email-Only Sign-In:**
- Only **`Campus User`** self-registration requires an official APU email: **`@mail.apu.edu.my`** displays **`Student`** and **`@apu.edu.my`** displays **`Staff`** in the UI (both share the exact same `CAMPUS_USER` role and permissions).
- All 3 invited staff roles (**`Admin`**, **`Collector`**, **`Technician`**) accept **any valid personal or work email** (stored strictly lowercase).
- **Sign-In (`Email + Password` Only):** Login strictly accepts **registered email + password only** — it rejects `Account Code` (`ACC-YYYY-XXXXXX`), legacy `TP`/`SF` IDs, mock short IDs, and internal UUIDs.

**Deactivated Staff Rule:** When a Collector or Technician account is set to `DEACTIVATED`, they can still log in **strictly to the `Ops Points & Payouts` page** to withdraw any remaining earned balance (and view read-only payout history once their balance reaches `0`). All other pages and operational actions are blocked. Admin can reactivate a `DEACTIVATED` staff member back to `ACTIVE` at any time.

---

## 1.3 Points, Deposit Stake & Cash Payouts at a Glance

| Role | Currency / Balance | How It Is Earned | How It Is Deducted / Used | Editable by Admin? |
| :--- | :--- | :--- | :--- | :---: |
| **Campus User** | **Eco-Points** *(Lifetime Score)* | Credited once when Technician finalizes an e-waste item, based on weight (`kg`):<br>• **Direct Reuse:** `30 pts/kg`<br>• **Repaired to Reuse:** `26 pts/kg`<br>• **Recycled (Direct or BER):** `15 pts/kg`<br>Formula: `Math.max(1, Math.round(weight_kg × rate))` (whole number, min `1 pt`). | **Never deducted.** Powers Recycler Level Tiers (`Bronze` / `Silver` / `Gold`), Leaderboard, and Impact Card. | Yes (rates per kg) |
| **Campus User** | **Reward Points** *(Spendable Balance)* | Credited **1:1 at the exact same amount** whenever Eco-Points are earned. | **Deducted on Reward Redemption only** (floor `0`). Never deducted for no-shows or strikes. | Yes (same rates) |
| **Anonymous Guest** | None | Always earns **`0` Eco-Points** and **`0` Reward Points**. | N/A | No |
| **Collector** | **Virtual Deposit Stake** (`deposit_stake_pts`) | Starts automatically at **`75 pts`** when account is created (**un-redeemable**). Refills automatically up to `75` from future completed shifts whenever below `75`. | **`-25 pts`** on shift `NO_SHOW` (floor `0`). Controls weekly slot claim limit (`75` = 3 slots, `50` = 2, `25` = 1, `0` = locked until Admin resets to `75`). | Reset to `75` at `0` |
| **Collector** | **Earned Ops Points** (`ops_points_balance`) | Completed shifts: **`+30 pts`** (1st shift/week), **`+20 pts`** (2nd–3rd shifts/week; max `70 pts/week`). If `deposit_stake_pts < 75`, earned points refill stake up to `75` first and only the excess enters `ops_points_balance`. | **`-10 pts`** weekly empty-slot miss penalty (floor `0`). Self-redeemed as cash at **`1 pt = RM 1.00`** (`PAY-xxxx`, instant status **`PAID`**). | Yes (rates & grace days) |
| **Technician** | **Earned Ops Points** (`ops_points_balance`) | Awarded once per item upon first final disposition **if completed within SLA** (`0 pts` if overdue):<br>• **Repaired to Reuse:** `+10 pts`<br>• **Direct Reuse:** `+5 pts`<br>• **Recycle (Direct or BER):** `+3 pts` | Self-redeemed as cash at **`1 pt = RM 1.00`** (`PAY-xxxx`, instant status **`PAID`**). | Yes (rates & SLA hours) |

**Ledger Integrity Rules:**
- Every staff point movement uses standardized double-entry accounts: **`SYSTEM_OPS_POOL`**, **`STAFF_OPS_POINTS`**, and **`PAYOUT_DISBURSED`** (plus explicit split logging whenever Collector shift earnings go toward a **Stake Top-Up** vs. **Shift Reward**).
- Admin can **never** withdraw cash on a staff member's behalf and can **never** manually edit or adjust ledger balances. All balances have a hard floor of `0`.

---

## 1.4 Photo Uploads, Phone Photo Sync & E-Receipt Rules

| Rule Area | Locked Specification |
| :--- | :--- |
| **Allowed File Types & Limits** | Only **`image/jpeg`**, **`image/png`**, and **`image/webp`** are accepted. Every uploaded image must be resized to **`1280px–1600px` max dimension** AND compressed under **`500 KB`** before uploading to **Cloudflare R2**. **Zero `.pdf` uploads** anywhere in the system. |
| **Collector Intake & Rejection Photos** | Mandatory **1 photo maximum** per accepted e-waste item (`APC-XXXXXX`) and per rejected non-e-waste record (`REJ-xxxx`). Retaking overwrites the previous photo; unused temporary photos are cleaned up after 24 hours. |
| **Same-Account Phone Photo Sync** | **No QR pairing modal and no separate `/collector/camera` page.** To use a phone camera alongside a booth laptop, the Collector simply logs into the same account on both devices and opens the **same active Counter Collection form**. Uploading a photo in the phone's normal photo field saves it temporarily (`pending_photos`) and syncs **only the photo** (no form text sync) to the laptop preview via Supabase Realtime (with 2-second polling fallback). Submitting the form on the laptop clears the temporary photo. Desktop displays a static passive label: **`Phone Sync Ready (Same Account)`**. |
| **Technician Batch Handover Photo** | Mandatory **1 handover proof photo** (`handoverPhoto`, JPEG/PNG/WebP, `< 500 KB`, Cloudflare R2) uploaded in the `Create Recycling Batch` panel and visually confirmed as a thumbnail inside the Double-Confirmation modal before locking the batch. |
| **Auto-Generated Electronic Recycle Receipt** | Generated automatically by the system the moment a Technician locks a recycling batch (`RCP-RB-xxx`, stored separately from `handoverPhoto`). Contains Batch ID, Authorized 3rd Party Recycler snapshot (`REC-xxx` + name), submission timestamp, 5-material weight breakdown, total weight, and status stamp (`Pending Admin` → `Confirmed`). **Private to Admin and Technician** — never shown to Campus Users. |
| **Out of Scope** | All Department of Environment (DOE) disposal manifest uploads, legal disposal cost filings, physical merchandise inventory/pickup scanning, and Salvage Parts harvesting are **not in scope**. |

---

## 1.5 Notification & Email Rules

| Channel | When It Is Used |
| :--- | :--- |
| **In-App Notifications (`notifications` table — Bell Icon)** | Persistent alerts saved per recipient (`title`, `message`, `target_url`): Booking confirmed/rescheduled/cancelled, **`Strike Issued`** alerts, Account Suspended/Unsuspended, Urgent Booth Closure, Eco-Points & Reward Points credited, Drop Request decisions, Handover submitted/confirmed/reassigned, Recycling Batch pending/confirmed, and Stake Reset. |
| **Live Queue Push (NOT Stored in `notifications`)** | Queue events (**`CALLED`**, **`SKIPPED`**, **`EVICTED`**) are **never** saved in the `notifications` table. Instead, the app subscribes live via **Supabase Realtime** (with 2–3 second polling fallback) directly to the active `queue_ticket` record to update the Live Queue screen and show a global in-app banner/toast (works for both Campus Users and Anonymous Guests). |
| **Email — Strictly 4 Triggers Only** | 1. **Email #1 (Auth):** Campus User Sign-Up Verification *(expires in 24 hours)*<br>2. **Email #2 (Auth):** Password Reset<br>3. **Email #3 (Auth):** Staff Account Invite *(expires in 24 hours)*<br>4. **Email #4 (Ops):** **Urgent Booth Closure** *(sent alongside In-App alert to all affected booked Campus Users when a staffed slot auto-closes or is closed by Admin)* |

---

## 1.6 End-to-End E-Waste Item Lifecycle Map

```text
[CAMPUS USER / GUEST]
  (Pre-Book Priority B001-B005 with 1-5 Declared Items DEC-xxx  OR  Walk-In Normal Queue Qxxx / Direct Walk-In)
         |
         v
[COLLECTOR — Counter Intake]
  ├── Non-E-Waste ──> Reject (COL-15: Reason + Notes + 1 Photo) ──> [REJECTED: REJ-xxxx] (0 pts, 0 strikes)
  └── Accepted E-Waste (All working, broken, or swollen-battery electronics)
        • Set Category (9 choices), Size Tier (3 choices), Normal Box vs. Fireproof Box (Final & Read-Only)
        • Attach 1 Photo + Print plain-text tag label [APC-XXXXXX] (Zero weight recorded here)
        • Status: RECEIVED
         |
         v  (Shift-End Embedded Handover -> Auto-Assigned to Least-Loaded Active Technician)
[HANDOVER: HND-xxx]  Status: AWAITING  (Collector can Cancel Handover before Tech confirms; row-locked)
  • Item Status: HANDOVER_SUBMITTED ("Handed Over")
         |
         v  (Technician reviews drawer, checks items / "Mark all checked" -> Confirm Receipt)
[TECHNICIAN — Unified Workbench]
  • Item Status: INSPECTING | Calendar SLA Starts (120h Normal / 72h Hazardous) | Weight: "Pending Weighing"
  • Technician enters first weight (> 0 kg) -> locks initial_weight_kg = actual_weight_kg
         |
         ├──(Normal only)──> Direct Reuse ─────────────────────────────┐
         ├──(Normal only)──> UNDER_REPAIR (Software &/or Hardware)     │
         │                     ├── Repaired ───────────────────────────┼──> [TERMINAL: REUSED]
         │                     └── BER (Beyond Economical Repair) ──┐  │     • Tech Ops Pts (+5/+10 if on-time)
         └──(Normal or Hazard)─> Direct Recycle ────────────────────┤  │     • User Eco & Reward Pts (30/26 pts/kg, always)
                                                                    v  │
                                                  Enter 5 Materials summing to actual_weight_kg
                                                  (Metals, Plastics, PCB, Batteries, Other)
                                                                    |
                                                                    v
                                                            [AWAITING_BATCH]
                                                              • Tech Ops Pts (+3 if on-time)
                                                              • User Eco & Reward Pts (15 pts/kg, always)
                                                                    |
                                                                    v  (Create Batch + Upload handoverPhoto + Double-Confirm)
                                                   [BATCH: RB-xxx -> PENDING_ADMIN]
                                                     • Auto-generates E-Receipt [RCP-RB-xxx]
                                                                    |
                                                                    v  (Admin Maker-Checker: Confirm Recycle ONLY)
                                                   [BATCH: CONFIRMED & TERMINAL: RECYCLED]
                                                     • E-Receipt stamped CONFIRMED
```

---

# Section 2: Role 1 — Campus User & Anonymous Guest

**Who Uses It:**
- **Campus User:** APU students and campus staff who sign up with their official APU email.
- **Anonymous Guest:** Campus visitors with no account who walk up to the booth during open hours.

**Main Screens (Campus User):**
1. **Sign-Up / Login / Forgot Password** (Auth screens)
2. **Dashboard** (Active booking/queue banner, Eco-Points & Reward Points summary, Recycler Tier progress, Impact summary)
3. **Book Slot** (Weekly schedule, Priority slot booking with 1–5 declared items, Reschedule & Cancel)
4. **Live Queue** (Booth QR / 4-char short code check-in, live position, skip/cooldown status — also accessible to Anonymous Guests)
5. **My Items** (Track accepted `APC-XXXXXX` items and rejected `REJ-xxxx` items)
6. **Rewards** (Browse digital vouchers & passes, redeem with Reward Points, view active/expired voucher QR codes)
7. **Leaderboard** (`This Month` & `All Time` Eco-Points rankings & podium)
8. **Collection Guide** (Accepted e-waste categories, Fireproof Box safety notes, prohibited non-e-waste list)
9. **Profile & Account Code** (Account Code / APU email lookup info, Edit Full Name, Strike tracker & suspension status)

### Phase Flow Diagram

```text
CAMPUS USER:
[Phase 1: Sign-Up & Profile] -> [Phase 2: Pre-Book Priority Slot] -> [Phase 3: Booth Check-In & Live Queue]
                                                                                   |
[Phase 6: Track Items, Eco-Points, Tiers & Vouchers] <-- [Phase 5: Strikes] <-- [Phase 4: Counter Drop-Off]

ANONYMOUS GUEST:
[Phase 3: Walk-In Check-In (Booth QR / Empty-Queue)] -> [Phase 4: Counter Drop-Off (0 Points, No Tracking)]
```

---

## Phase 1: Registration, Login & Profile

### 1.1 Campus User Self-Registration & Authentication *(Auth Screens & Profile)*
- **Purpose:** Lets APU students and staff create their own Campus User account, verify their APU email, sign in strictly by email + password, reset forgotten passwords, and view their Account Code for booth check-in.
- **How It Works (Step-by-Step):**
  1. User opens the Sign-Up page and enters their Full Name, official APU email address, and Password.
  2. System sends **Auth Email #1 (Sign-Up Verification)** with an activation link valid for **24 hours**.
  3. User clicks the link within 24 hours to activate their account (`ACTIVE`) and logs in using their **registered email + password only** (signing in with `ACC-YYYY-XXXXXX`, legacy `TP`/`SF` IDs, mock short IDs, or internal UUIDs is rejected). If expired, user requests a new verification email.
  4. If the user forgets their password, they request **Auth Email #2 (Password Reset)** from the Login screen.
  5. Inside **Profile & Account Code**, the user can view their Account Code (`ACC-YYYY-XXXXXX`) and APU email (used by Collectors during Empty-Queue Direct Walk-In — **no Personal Profile QR is used**) and update their Full Name (disabled while `SUSPENDED`).
- **Requirements & Inputs:**
  - Required at sign-up: Full Name, valid APU email (`@mail.apu.edu.my` or `@apu.edu.my`), Password.
  - Required at sign-in: Registered email + Password only.
  - Profile view shows APU email, dynamic UI label (**`Student`** for `@mail.apu.edu.my`; **`Staff`** for `@apu.edu.my` — both share the identical `CAMPUS_USER` role & permissions), and Account Code (`ACC-YYYY-XXXXXX`; internal UUIDs remain strictly private).
- **Rules, Limits & Edge Cases:**
  - Verification links automatically **expire after 24 hours**.
  - Users with status `BANNED` are **completely blocked from logging in** (shown a permanent ban notice).
  - Users with status `SUSPENDED` can log in to view history, strikes, leaderboard, and guide, but cannot book, join queue, redeem rewards, or edit profile details.
- **What Happens Next (System Outputs):**
  - Account created as `ACTIVE` upon email verification (`strike_count = 0`, `eco_points = 0`, `reward_points = 0`).
  - Auth Emails #1 and #2 dispatched when triggered.

---

## Phase 2: Pre-Booking a Priority Slot (Campus Users Only)

### 2.1 Book a Priority Slot & Declare Items *(Book Slot)*
- **Purpose:** Allows registered Campus Users to reserve a guaranteed Priority Queue spot (`B001`–`B005`) for an upcoming staffed booth slot and pre-declare the exact 1–5 e-waste items they plan to bring.
- **How It Works (Step-by-Step):**
  1. From **Sunday `00:00 MYT`** onward, user opens **Book Slot** and views the week's 6 slots (Mon/Wed/Fri, `09:00–11:00` and `15:00–17:00 MYT`).
  2. User selects a staffed slot that has remaining Priority capacity (spots left out of `5`). Unstaffed slots appear as **`Temporarily Closed`** and cannot be selected.
  3. User declares **`1` to `5` specific items** (`DEC-xxx`), choosing each item's **Category**, **Size Tier**, and entering a **Model / Description**.
  4. User ticks the mandatory **Ownership Transfer Checkbox**: *"I confirm ownership transfers permanently to the APU E-Waste Initiative upon drop-off (non-returnable)."*
  5. User reviews the summary and confirms the booking.
- **Requirements & Inputs:**
  - Selected open slot (`SLT-XXXX`).
  - `1–5` declared items: **Category** (9 canonical choices), **Size Tier** (`Small`, `Medium`, `Large`), **Model / Description** (required text).
  - **Ownership Transfer Checkbox** (mandatory).
- **Rules, Limits & Edge Cases:**
  - **Booking Window:** Opens **Sunday `00:00 MYT`**; closes **`23:59 MYT` the night before** each slot.
  - **Slot Capacity:** Maximum **5 Priority bookings per slot** (`B001`–`B005`). Confirming decrements available spots immediately.
  - **Active Booking Limit:** Maximum **1 active Priority booking per Campus User** at any time.
  - Blocked when account is `SUSPENDED` or `BANNED`.
- **What Happens Next (System Outputs):**
  - Booking created (`BKG-YYYY-XXX`, status `CONFIRMED`), Priority ticket assigned (`B001`–`B005`), and `1–5` declared item records (`DEC-xxx`, status `PENDING`) saved.
  - In-App notification sent confirming the booking.

### 2.2 Reschedule or Cancel an Active Booking *(Book Slot)*
- **Purpose:** Lets users adjust plans freely before the cutoff, while discouraging last-minute cancellations that waste scarce Priority slots.
- **How It Works (Step-by-Step):**
  1. User opens their active booking card on **Book Slot**.
  2. **Before `23:59 MYT` the night before:** User can click **`Reschedule Slot`** (pick another open slot in the same week, carrying over their declared items) OR **`Cancel Booking`** with **`0` strikes**.
  3. **After `23:59 MYT` the night before:** `Reschedule Slot` is disabled. User may still click **`Cancel Booking`**, which displays a clear **`+1 Strike` warning** before confirming.
- **Requirements & Inputs:**
  - Reschedule: target open slot with `spotsLeft > 0`.
  - Cancel: confirmation modal (shows `0 Strike` before cutoff, or `+1 Strike (Late Cancellation)` after cutoff).
- **Rules, Limits & Edge Cases:**
  - **Free Cutoff:** Strictly before **`23:59 MYT` the night before** the booked slot.
  - **Late Cancellation Penalty:** Cancelling after `23:59 MYT` (or leaving an active Priority queue ticket at the booth) immediately issues **`+1 Strike` (`LATE_CANCELLATION`)** and releases the Priority spot.
  - **Urgent Booth Closure Protection:** If the booth slot flips to `TEMPORARILY_CLOSED` (due to Collector no-show or Admin emergency closure), the booking is automatically cancelled with **`0` strikes**.
- **What Happens Next (System Outputs):**
  - Booking updates to `CANCELLED` (or moves to the new slot on reschedule) and restores `spotsLeft` on the old slot.
  - On Late Cancellation: `strike_count` increments (`LATE_CANCELLATION`), permanent `Strike Issued` In-App notification saved, and Strike 3 / 4 / 5 rules evaluate immediately.

---

## Phase 3: Arriving at the Booth & Live Queueing (Campus User & Anonymous Guest)

### 3.1 Join Live Queue & Track Position *(Live Queue)*
- **Purpose:** Manages fair, real-time queueing at the physical booth for Pre-Booked Priority users, Registered Walk-In users, and Anonymous Guests.
- **How It Works (Step-by-Step):**
  1. **Priority User (`B001`–`B005`):** Automatically sees their Priority ticket active on **Live Queue** once the booth opens (no need to scan the Walk-In QR).
  2. **Registered Walk-In or Anonymous Guest (`Qxxx`):** Scans the dynamic **Booth Check-In QR** (or types the **4-character Short Code** displayed at the booth) to join the **Normal Queue**.
  3. **Empty-Queue Direct Walk-In:** If `0` tickets are waiting in the queue, the visitor can walk straight up to the counter; Collector looks up a **verified, `ACTIVE` Campus User** by **Account Code (`ACC-YYYY-XXXXXX`) or official APU email**, or starts a **`Guest Drop-Off`** directly.
  4. While waiting, the visitor watches `Now Calling` and `Up Next` update in real time. When called, both the Live Queue screen and a global top banner/toast alert them immediately to proceed to the counter.
- **Requirements & Inputs:**
  - Walk-in check-in requires the live **4-character Booth Check-In Code** (or QR scan) while the booth is `OPEN` and before the 2-hour check-in cutoff.
  - Anonymous Guest enters via the public walk-in screen without logging in.
- **Rules, Limits & Edge Cases:**
  - **Dynamic Code Rotation:** The Booth Check-In QR and 4-character short code rotate automatically every **`45 seconds`** to prevent remote queue jumping.
  - **2-Hour Shift Cutoff:** At `11:00 MYT` or `17:00 MYT`, new queue check-ins are blocked; everyone already in the queue continues to be served until finished.
  - **Exact Skip & Cooldown Rules:**
    - **Priority (`B001`–`B005`):** Up to **3 skips** (no 10-minute grace window). On Skip `1/3` or `2/3`, the ticket rotates behind the first waiting Normal visitor (`N1`) — or behind the contiguous Priority block behind `N1` (ahead of `N2`). On Skip `3/3`, ticket is marked `NO_SHOW`, **`+1 Strike` (`BOOKING_NO_SHOW`)** is issued, and a pop-up offers to opt into the Normal Queue.
    - **Registered Walk-In (`Qxxx`):** Up to **2 skips**. Skip `1/2` moves ticket to back of queue. Skip `2/2` removes the ticket, issues **`+1 Strike` (`NORMAL_QUEUE_NO_SHOW`)**, and triggers a **5-minute account cooldown** (cannot re-join until the timer expires — `Back to Check-In` cannot bypass cooldown).
    - **Anonymous Guest (`Qxxx`):** Up to **1 skip**. Skip `1/1` removes the ticket, triggers a **5-minute cooldown (server-enforced per guest session)**, and displays a pop-up encouraging APU account registration (`0` strikes).
  - **Leaving Queue:** Leaving an active Priority ticket issues **`+1 Strike` (`LATE_CANCELLATION`)**. Leaving a Normal Queue ticket incurs `0` strikes.
- **What Happens Next (System Outputs):**
  - Real-time queue state (`WAITING`, `CALLED`, `SKIPPED`, `SERVING`, `COMPLETED`, `NO_SHOW`, `EVICTED`) pushed via **Supabase Realtime** (never inserted into `notifications`).
  - Strikes triggered by `3/3` Priority skip, `2/2` Registered Walk-In skip, or Priority leave are permanently saved in `notifications`.

---

## Phase 4: Counter Drop-Off & Tagging

### 4.1 Hand Over Items at the Counter *(Physical Booth → Synced to `My Items`)*
- **Purpose:** Completes the physical handover of e-waste to the Collector and generates official tracking records.
- **How It Works (Step-by-Step):**
  1. Visitor presents their electronics when called to the counter.
  2. **Priority Visitors:** Collector verifies each of their `1–5` declared items (`DEC-xxx`) individually as Accepted, Rejected (Non-E-Waste), or Not Brought.
  3. **Normal Queue Walk-In Visitors:** Collector processes up to **5 items total per visit** (both Accepted E-Waste and Rejected Non-E-Waste count toward the 5-item cap). If the visitor has more items, they simply re-queue. *(Cap can only be overridden during an Empty-Queue Direct Walk-In.)*
  4. For every accepted e-waste item, the Collector attaches a printed plain-text tag label (**`APC-XXXXXX`**). Any non-e-waste item is logged as a rejection (**`REJ-xxxx`**) and handed back immediately.
- **Requirements & Inputs:** No form input needed from the Campus User/Guest at the counter (Collector logs everything).
- **Rules, Limits & Edge Cases:**
  - **All E-Waste Accepted:** Working, broken, damaged, and swollen/leaking battery devices are all accepted (hazardous battery items go safely into the Fireproof Box). Only non-e-waste is rejected.
  - **Non-E-Waste Rejections (`REJ-xxxx`):** Carry **`0` points** and **`0` strikes**.
  - **No Post-Visit `DEC-xxx` Screen:** Campus Users do not need a separate declared-item reconciliation page; accepted items (`APC-XXXXXX`) and rejected items (`REJ-xxxx`) appear directly in **`My Items`**.
- **What Happens Next (System Outputs):**
  - Registered Campus Users immediately see newly accepted items (`APC-XXXXXX`, status **`Received`**) and any rejected non-e-waste records (`REJ-xxxx`, status **`Rejected`**) inside **`My Items`**.
  - Anonymous Guests earn `0` points and receive no online tracking record.

---

## Phase 5: Automated Strikes, Account Standing & Bans

### 5.1 Strike Escalation & Rolling 6-Month Reset *(Account Status)*
- **Purpose:** Encourages reliable booth attendance using fair, automated warnings, temporary freezes requiring Admin review, and permanent bans for repeat offenders.
- **How It Works (Step-by-Step):**
  1. Every automated strike increments `strike_count`, saves a permanent **`Strike Issued`** notification, and records the timestamp and reason (`BOOKING_NO_SHOW`, `NORMAL_QUEUE_NO_SHOW`, or `LATE_CANCELLATION`).
  2. Users can view their strike count (`0–5`), strike history, and exact expiry date on **Account Status**.
  3. If frozen at Strike `3` or Strike `4` (`SUSPENDED`), the user contacts Admin offline to explain and request an unsuspend.
- **Requirements & Inputs:** Read-only for Campus Users (only Admin can lift a `SUSPENDED` freeze; Admin cannot waive strikes).
- **Rules, Limits & Edge Cases:**
  - **Strikes `1`–`2` (`ACTIVE` — Warning):** Uses a **rolling 6-month expiry** based on the **latest strike date** (`strikes_expire_at = latest_strike.created_at + 6 months`). Example: if Strike 1 was on `01 Oct 2026` and Strike 2 is on `24 Dec 2026`, all active strikes expire together on `24 Jun 2027` (`strike_count` resets to **`0`**) if no new strikes occur.
  - **Strike `3` (Auto-`SUSPENDED`):** Account automatically freezes into read-only mode (cannot book, join walk-in queue, redeem rewards, or edit profile) AND the **6-month expiry clock pauses** so the account cannot auto-unsuspend through time alone. Once Admin manually unsuspends the account, `strike_count` remains **`3`** and the clear-all-strikes expiry updates to **`unsuspend_date + 6 months`**.
  - **Strike `4` (Auto-Re-`SUSPENDED`):** If an unsuspended Strike-3 user receives a 4th strike before the 6-month clean window completes, the account **auto-suspends again** and pauses the clock. Once Admin manually unsuspends, `strike_count` remains **`4`** and expiry updates to **`unsuspend_date + 6 months`**.
  - **Strike `5` (`BANNED`):** Account is **permanently banned**. The user is completely blocked from logging into the website, and the ban **never** auto-expires even after 6 months.
  - **Admin Manual Ban:** Admin may also manually permanently ban an account for severe abuse (same full login block).
- **What Happens Next (System Outputs):**
  - `user.status` updates (`ACTIVE` / `SUSPENDED` / `BANNED`), `strikes_expire_at` updates or pauses, and a permanent `Strike Issued` / `Account Suspended` In-App notification is recorded.

---

## Phase 6: Item Tracking, Eco-Points, Gamification & Digital Rewards

### 6.1 Track Donated Items *(My Items)*
- **Purpose:** Gives Campus Users transparent live tracking of every e-waste item they donated from counter intake through final reuse or recycling.
- **How It Works (Step-by-Step):**
  1. User opens **My Items** and filters by status (`All`, `At Booth`, `In Lab`, `Completed`, `Rejected`) or searches by `APC-XXXXXX` / model.
  2. Clicking an item opens its timeline and details (category, size tier, bench weight once weighed by Technician, disposition outcome, and Eco-Points / Reward Points earned).
- **Requirements & Inputs:** Search bar and status filter pills (read-only view).
- **Rules, Limits & Edge Cases:**
  - **Visible Status Flow:** **`Received`** → **`Handed Over`** *(visible as an active status)* → **`Inspecting`** / **`Under Repair`** → **`Reused`** or **`Awaiting Batch`** → **`Recycled`** (plus **`Rejected`** for `REJ-xxxx`).
  - **Strict Privacy Protection:** Authorized 3rd Party Recycler names, Technician handover proof photos, and Electronic Recycle Receipts (`RCP-RB-xxx`) are **never** shown to Campus Users or returned in Campus User APIs. Completed recycling timelines simply display **`"Confirmed recycled"`**.
- **What Happens Next (System Outputs):** Read-only live status updates reflecting Collector, Technician, and Admin milestones.

### 6.2 Eco-Points, Recycler Tiers, Leaderboard & Impact Card *(Dashboard & Leaderboard)*
- **Purpose:** Motivates ongoing campus e-waste recycling through transparent environmental metrics and friendly campus competition without punishing users for redeeming rewards.
- **How It Works (Step-by-Step):**
  1. When a Technician finalizes an item (`REUSED` or `AWAITING_BATCH`), the system calculates `Math.max(1, Math.round(actual_weight_kg × rate_per_kg))` and credits the exact same amount to **both** **Eco-Points** and **Reward Points**.
  2. **Dashboard** displays **Eco-Points** and **Reward Points** distinctly, alongside the user's **Recycler Level Tier** (`Bronze` at `500`, `Silver` at `1,000`, `Gold` at `3,000` lifetime Eco-Points), and **Your Recycling Impact** card (total weight recycled/reused, estimated CO₂ saved, trees equivalent, and `Reused` [showing `Repaired` inside] vs. `Recycled` breakdown).
  3. **Leaderboard** ranks Campus Users by **Eco-Points** across **`This Month`** and **`All Time`** tabs (Top-3 Podium + ranked table + pinned `You` row).
- **Requirements & Inputs:** Read-only views; tab switcher (`This Month` / `All Time`).
- **Rules, Limits & Edge Cases:**
  - **Eco-Points are NEVER deducted** when redeeming rewards — spending Reward Points never drops a user's Tier or Leaderboard rank.
  - Points are strictly awarded on Technician final disposition, unaffected by whether the Technician met SLA.
- **What Happens Next (System Outputs):** In-App notification sent when Eco-Points & Reward Points are credited for an item.

### 6.3 Redeem Digital Vouchers & Passes *(Rewards)*
- **Purpose:** Lets Campus Users spend their **Reward Points** on digital campus vouchers and passes (e.g., Cafeteria Voucher, Bookshop Voucher, Workshop Pass).
- **How It Works (Step-by-Step):**
  1. User opens **Rewards** and browses active digital vouchers/passes (seeing point cost, remaining stock, and validity period).
  2. User selects a voucher and clicks **`Redeem`**, reviews the confirmation modal (which confirms Reward Points will be deducted while Eco-Points & Tier stay untouched), and confirms.
  3. Reward Points deduct **instantly**, and the user immediately receives their **Digital Voucher QR & Code** (`VCH-XXXXX`) with its **`expires_at` expiry date**.
  4. User presents the QR code directly at the participating campus vendor/organization (e.g., cafeteria cashier, bookshop counter, or workshop organizer) before it expires.
- **Requirements & Inputs:** Selected active reward item with `stock > 0` and sufficient `reward_points_balance`.
- **Rules, Limits & Edge Cases:**
  - **Digital Vouchers & Passes Only:** No physical merchandise (such as totes or tumblers) and **no Admin pickup QR scan** in APCycle — vouchers are scanned/honored directly by the issuing vendor/organization.
  - **Voucher Statuses:** Issued immediately as **`ACTIVE`** (valid until `expires_at`), then automatically transitions to **`EXPIRED`** once `expires_at` passes.
  - Blocked while user account is `SUSPENDED` or `BANNED`.
- **What Happens Next (System Outputs):**
  - `reward_points_balance` decrements immediately (Eco-Points unchanged), catalog stock decrements by `1`, and voucher record (`VCH-XXXXX`, status `ACTIVE`, with `expires_at`) appears under **My Vouchers**.

---

# Section 3: Role 2 — Collector

**Who Uses It:** Admin-invited frontline booth staff responsible for staffing shifts, running queues, inspecting and logging drop-offs, printing item tags, and handing sorted boxes over to Technicians.

**Account Type:** Staff-Only Account (`INVITED` → self-activated `ACTIVE` → `DEACTIVATED` → Admin-reactivatable `ACTIVE`; zero Campus User features; zero User Strikes; starts with `75 pts` virtual `deposit_stake_pts`).

**Main Screens (4 Core Pages + Counter Subpage + Drawer Guide):**
1. **Duty Schedule** (Browse/claim next week's slots, submit Drop Requests, view current week shifts)
2. **Live Booth & Queue** (Pre-shift `Confirm Opening`, `Open Booth`, Booth Check-In QR & 45s Short Code, Pause/Resume, `Now Calling` & `Up Next`, Empty-Queue Direct Walk-In)
   - *Subpage:* **Counter Collection** (Priority `DEC-xxx` verification, Normal Queue intake & `COL-15` rejections, same-form phone photo sync, inline `Print Tag`)
3. **Collected Items** (View shift items, pre-handover edits, reprint `APC-XXXXXX` tags, embedded 2-box `Submit Handover` & `Cancel Handover`)
4. **Ops Points & Payouts** (Virtual Deposit Stake gauge, earned `ops_points_balance`, split ledger, attendance history, `1 pt = RM 1.00` Cash Payouts)
5. **Booth Guide** *(accessible via Sidebar / Mobile Slide-Out Drawer)*

*Mobile Bottom Navigation:* **`Schedule | Live Booth | Items | Points`** (with `Booth Guide` in the slide-out drawer — no separate mobile Camera tab and no `/collector/camera` page).

### Phase Flow Diagram

```text
[Phase 1: Mon-Sat Claim / Request Drop] -> [Phase 2: Pre-Shift Confirm (T-120..T-30) & Open Booth]
                                                               |
[Phase 4: Counter Intake, Photo Sync & 2 Boxes] <--- [Phase 3: Live Queue, Skip Rotation & 2h Close]
        |
        v
[Phase 5: Embedded Shift-End Handover] -> [Phase 6: Stake Auto-Replenish, Weekly Eval & Cash Payouts]
```

---

## Phase 1: Weekly Roster Claiming & Drop Requests (Mon–Sat, Week Before)

### 1.1 Claim Upcoming Booth Slots *(Duty Schedule)*
- **Purpose:** Allows Collectors to staff the 6 weekly booth slots for the following week while preventing unreliable over-claiming through the Virtual Deposit Stake cap.
- **How It Works (Step-by-Step):**
  1. During **Monday–Saturday**, Collector opens **Duty Schedule** (`Next Week` tab) showing all 6 Mon/Wed/Fri slots (`09:00–11:00` and `15:00–17:00 MYT`).
  2. Collector clicks **`Claim Slot`** on any `UNCLAIMED` slot up to their current dynamic weekly claim cap.
- **Requirements & Inputs:** Selected `UNCLAIMED` slot (`SLT-XXXX`) during the open Mon–Sat claiming window.
- **Rules, Limits & Edge Cases:**
  - **Dynamic Stake-Based Weekly Cap:** `maxClaimableSlots = min(3, floor(deposit_stake_pts ÷ 25))` (every `25 pts` of virtual deposit stake unlocks `1` weekly slot, up to `3` slots max):
    - `75 pts` → **3 slots/week**, `50 pts` → **2 slots/week**, `25 pts` → **1 slot/week**, `< 25 pts` (`0`) → **0 slots (claiming locked until Admin resets stake to `75`)**.
  - **Sunday `00:00 MYT` Lock:** At Sat `23:59 MYT`, the system snapshots `empty_slots_at_lock`. At Sun `00:00 MYT`, claiming and drop requests lock, and any remaining `UNCLAIMED` slots automatically become `TEMPORARILY_CLOSED`.
- **What Happens Next (System Outputs):**
  - Slot status updates `UNCLAIMED → CLAIMED` (assigned to Collector) and logs `SLOT_CLAIMED`.

### 1.2 Submit a Drop Request *(Duty Schedule)*
- **Purpose:** Lets a Collector ask Admin to release or reassign a claimed slot before the weekly roster locks.
- **How It Works (Step-by-Step):**
  1. During **Monday–Saturday**, Collector clicks **`Request Drop`** on one of their claimed slots for next week.
  2. Collector enters a mandatory reason and submits the request to Admin.
- **Requirements & Inputs:** Mandatory text reason.
- **Rules, Limits & Edge Cases:**
  - **No Free Self-Drop:** Even Mon–Sat requires Admin approval.
  - **Disabled After Sun `00:00 MYT`:** Once the roster locks on Sunday, `Request Drop` is completely disabled. (If an emergency happens after lock, Collector must contact Admin offline for an Admin Emergency Override, or miss opening and trigger auto-close + `-25` stake penalty.)
  - Approved Drop Requests cause **`0` points change**.
- **What Happens Next (System Outputs):**
  - Slot status updates to `PENDING_DROP`, logs `DROP_REQUESTED`, and notifies Admin.

---

## Phase 2: Pre-Shift Confirmation & Booth Opening (Slot Day)

### 2.1 Confirm Opening & Open Booth *(Live Booth & Queue)*
- **Purpose:** Verifies the Collector is physically ready before the shift starts so booked students are warned early if a Collector fails to show up.
- **How It Works (Step-by-Step):**
  1. During the mandatory **Pre-Shift Confirm Window (`T-120` to `T-30` minutes before shift start)**, Collector taps **`Confirm Opening`**:
     - `09:00–11:00 MYT` shift → confirm between **`07:00–08:30 MYT`**.
     - `15:00–17:00 MYT` shift → confirm between **`13:00–14:30 MYT`**.
  2. At shift start (`09:00` or `15:00 MYT`), Collector taps **`Open Booth`** to start live queue operations and display the rotating **Booth Check-In QR + 4-character Short Code**.
- **Requirements & Inputs:** One-tap `Confirm Opening` within window, then `Open Booth` by `T+15`.
- **Rules, Limits & Edge Cases:**
  - **Auto-Close at `T-30` (`08:30` / `14:30 MYT`):** If Collector did not tap `Confirm Opening` in time, the slot automatically flips to **`TEMPORARILY_CLOSED`**.
  - **Safety Fallback at `T+15` (`09:15` / `15:15 MYT`):** If Collector confirmed opening but still never clicked `Open Booth` by `T+15`, the exact same auto-closure triggers.
  - **Penalty & User Protection:** Either failure triggers Collector `NO_SHOW` (**`-25 pts` deducted from `deposit_stake_pts`**, floor `0`; existing already-claimed future shifts are not auto-cancelled), cancels all booked Priority appointments on that slot with **`0` user strikes**, and sends **Email #4 + In-App** to affected booked users plus an In-App alert to Admin.
- **What Happens Next (System Outputs):**
  - Normal open: Slot status transitions `CLAIMED → CONFIRMED → OPEN`, Booth Check-In QR & 45s rotating short code activate.
  - Auto-close: Slot transitions to `TEMPORARILY_CLOSED`, logs `NO_SHOW` & `BOOTH_AUTO_CLOSED`, triggers Email #4 + In-App.

---

## Phase 3: Live Booth & Queue Management

### 3.1 Manage Live Queue, Skip Rotation & 2-Hour Shift Close *(Live Booth & Queue)*
- **Purpose:** Keeps booth traffic moving fairly between Priority bookings and walk-ins with strict anti-abuse skip limits and clean shift closing.
- **How It Works (Step-by-Step):**
  1. Collector sees **`Now Calling`** at top and **`Up Next`** below (Priority `B001`–`B005` showing declared item counts, followed by Normal Queue `Qxxx`).
  2. Collector clicks **`Call Next`** → starts counter collection (`Start Collection`), or if visitor doesn't show up after 60 seconds, clicks **`Skip`**.
  3. Collector can click **`Show Booth Code`** (displays full-screen Booth Check-In QR + 45s rotating 4-char code) or **`Pause Booth` / `Resume Booth`** (pauses the 60s skip timer cleanly).
  4. **Empty-Queue Direct Walk-In:** When `0` tickets are waiting in `Up Next`, Collector clicks **`Start Walk-In Collection`** → looks up a **verified, `ACTIVE` Campus User** by **Account Code (`ACC-YYYY-XXXXXX`) or official APU email**, OR selects **`Guest Drop-Off`**.
  5. **2-Hour Automatic Shift End (No Manual `Close Booth` Button):** There is no manual close button. At the **2-hour mark** (`11:00 MYT` or `17:00 MYT`), the system automatically **blocks new users from joining the queue** (check-ins closed), allows the Collector to **finish serving all visitors already in the queue**, and automatically closes & completes the shift once the last visitor in queue finishes.
- **Requirements & Inputs:**
  - Empty-Queue Direct Walk-In: verified, `ACTIVE` Campus User lookup by valid Account Code (`ACC-YYYY-XXXXXX`) or official APU email, or explicit `Guest Drop-Off` selection (no Personal Profile QR).
- **Rules, Limits & Edge Cases:**
  - **60-Second Skip Lock:** `Skip` stays disabled for 60 seconds after calling a ticket (paused time does not count).
  - **No `Undo` Button** and **zero `Cooldown` rows** displayed inside `Up Next`.
  - **Priority Rotation Algorithm (Max 3 Skips):**
    - Skip `1/3` or `2/3`: Find the first Normal user (`N1`) waiting in `Up Next`. If none, move Priority ticket to back. If `N1` exists and no Priority ticket sits behind `N1`, insert immediately after `N1`. Otherwise insert at the back of that contiguous Priority block (ahead of `N2`).
    - *Example:* `P1, P2, P3, N1, N2, N3` → `P1` done → `P2` skipped → `P3, N1, P2, N2, N3` → `P3` skipped → **`N1, P2, P3, N2, N3`**.
    - Skip `3/3`: Marked `NO_SHOW`, **`+1 Strike` (`BOOKING_NO_SHOW`)**, Normal Queue opt-in pop-up sent to user.
  - **Registered Walk-In (Max 2 Skips):** `1/2` → back of queue; `2/2` → removed + **`+1 Strike` (`NORMAL_QUEUE_NO_SHOW`)** + **5-min account cooldown**.
  - **Anonymous Guest (Max 1 Skip):** `1/1` → removed + **APU registration pop-up** + **5-min cooldown (server-enforced per guest session)** (`0` strikes).
  - **Empty-Queue Cap Override:** Direct Walk-In (when `0` tickets wait) unlocks the 5-item visit cap override.
- **What Happens Next (System Outputs):**
  - Real-time ticket updates pushed via Supabase Realtime; strikes saved in `notifications` + audit logs; on shift completion after final visitor past the 2-hour mark, Collector shift points are evaluated & credited (Phase 6).

---

## Phase 4: Counter Intake, Same-Form Phone Photo Sync, Rejections & 2-Box Segregation

### 4.1 Log Accepted E-Waste (`COL-16`), Reject Non-E-Waste (`COL-15`) & Print Item Tags *(Counter Collection)*
- **Purpose:** Records every accepted e-waste item accurately with photo proof, box segregation, and a printed `APC-XXXXXX` tag label, while logging any rejected non-e-waste cleanly.
- **How It Works (Step-by-Step):**
  1. **Priority Visit (`B001`–`B005` — Declared-Item Verification):**
     - Form displays the visitor's `1–5` declared items (`DEC-xxx`). Selecting a `PENDING` item pre-fills Category, Size Tier, and Model/Description (Collector can adjust if the physical item differs).
     - Collector resolves each `DEC-xxx` individually as:
       1. **Accept (`COL-16`):** Toggle **`is_hazardous`** (`Normal Box` vs. `Fireproof Box`), attach **1 mandatory photo**, and save → creates `APC-XXXXXX` and marks `DEC-xxx` as **`ACCEPTED`**.
       2. **Reject Non-E-Waste (`COL-15`):** Switch to Reject tab, choose **Rejection Reason**, enter **Notes**, attach **1 mandatory photo**, and record → creates `REJ-xxxx`, hands item back, and marks `DEC-xxx` as **`REJECTED`**.
       3. **Mark Not Brought:** If visitor didn't bring that declared item, click **`Mark Not Brought`** → marks `DEC-xxx` as **`MISSING`** (no photo required).
     - Once all declared items are resolved, the page **stays on the resolved summary screen** displaying inline **`Print Tag`** buttons for every accepted `APC-XXXXXX` item until the Collector clicks **`Complete Visit & Call Next`**.
  2. **Normal Queue (`Qxxx`) & Direct Walk-In Visit:**
     - Collector logs each item as either **Accept E-Waste (`COL-16`)** or **Reject Non-E-Waste (`COL-15`)**.
     - **Combined 5-Item Visit Cap:** Both **Accepted E-Waste** and **Rejected Non-E-Waste** count toward the **maximum 5 items per visit** (unless Empty-Queue Direct Walk-In cap override is active).
     - On the **5th item** (e-waste or non-e-waste), **`Add Another`** is disabled. Collector confirms, proceeds to print the **`APC-XXXXXX`** tag labels for all accepted items, and completes the visit. If the visitor has more items, they simply re-queue.
  3. **Same-Form Phone Photo Sync (Optional Dual-Device):**
     - Desktop Counter Collection always displays a static passive label: **`Phone Sync Ready (Same Account)`** (no QR modal, no heartbeat tracking).
     - If using a phone for photos, Collector logs into the same account on their phone, opens the **same active Counter Collection form**, and uses its normal photo upload/camera button. The photo uploads to `pending_photos` and appears automatically in the laptop's photo preview (via Supabase Realtime / 2s polling; no text fields sync). Submitting on the laptop attaches the photo and clears `pending_photos`.
     - Single-device laptop (webcam/file upload) and single-device phone (native camera/upload) work directly in the same form.
- **Requirements & Inputs:**
  - **Accept (`COL-16`):** Category (9 choices, required), Model/Description (required), Size Tier (`Small` / `Medium` / `Large`, required), `is_hazardous` toggle (`Normal Box` vs. `Fireproof Box`), **1 mandatory photo** (`JPEG/PNG/WebP`, resized `1280px–1600px`, `< 500 KB`). **NO weight input.**
  - **Reject (`COL-15`):** Rejection Reason (6 dropdown choices, required), Notes (required), **1 mandatory photo** (`JPEG/PNG/WebP`, resized `1280px–1600px`, `< 500 KB`).
- **Rules, Limits & Edge Cases:**
  - **Accept ALL E-Waste** (working, broken, swollen/leaking battery); reject **only non-e-waste**.
  - **`category` & `is_hazardous` Immutability:** Flagged once by Collector; **Technician cannot edit them later**.
  - **2-Box Segregation (No Cabinet Log):** Standard items go in **Normal Box**; swollen/leaking batteries go in **Fireproof Box**.
  - **Plain-Text Tag Label:** Every accepted item gets a printed plain-text tag showing `APC-XXXXXX`, category, size tier, and box/hazard flag (no item QR code).
  - **Pre-Handover Edits:** While items are still `RECEIVED` (before handover confirmation), Collector can edit item details inside **Collected Items** (mandatory reason logged to `audit_logs`) or reprint tags.
- **What Happens Next (System Outputs):**
  - Accepted items saved as `RECEIVED` (`APC-XXXXXX`, `initial_weight_kg = NULL`, `actual_weight_kg = NULL`, linked to Campus User `user_id` or `NULL` for Guest).
  - Rejections saved as `REJ-xxxx` (`0` points, `0` strikes).
  - Item immediately appears in Collector's **Collected Items** and (for Campus Users) in **`My Items`**.

---

## Phase 5: Shift-End Handover & Pre-Confirm Cancellation

### 5.1 Embedded 2-Box Handover Submission & Cancellation *(Collected Items)*
- **Purpose:** Transfers physical and digital custody of all collected items in a shift cleanly to the least-loaded active Technician without manual bias or race conditions.
- **How It Works (Step-by-Step):**
  1. Collector places both the **Normal Box** and **Fireproof Box** inside the Technician Room storage area.
  2. Inside **Collected Items**, Collector clicks **`Submit Handover (X)`**.
  3. Modal shows the 2-box summary (**Fireproof Box pinned at top**, collapsible/searchable — **no Technician dropdown**).
  4. Collector ticks the physical placement confirmation checkbox and submits.
  5. **Cancel Handover (Pre-Confirm Only):** While their own Collector-originated handover (`origin = COLLECTOR`) is still `AWAITING` (before the assigned Technician clicks `Confirm Receipt`), Collector can click **`Cancel Handover`** in the awaiting banner to unlock all items back to editable `RECEIVED`.
- **Requirements & Inputs:** At least `1` `RECEIVED` item + physical placement checkbox ticked.
- **Rules, Limits & Edge Cases:**
  - **Collector Cancel Protection:** Collectors may only cancel their own Collector-originated (`origin = COLLECTOR`) `AWAITING` handovers; any attempt to cancel an `ADMIN_REASSIGN` transfer handover is rejected with **`403`**.
  - **Automatic Least-Loaded Assignment:** System atomically assigns the entire handover (`HND-xxx`) to the **`ACTIVE` Technician** with the **fewest open items** (`AWAITING` assigned items + `Owned Open` items). **Tie-breaker:** Technician whose **most recent confirmed handover (`confirmed_at`) is longest ago** (`NULLS FIRST`, then lowest account `id`).
  - **Zero Weight Passed; Clean Metadata:** Handover passes `APC-XXXXXX`, `category`, `size_tier`, `is_hazardous`, photo, and clean `donor_user_id` (`NULL` for Guest) — **zero weight values**.
  - **Row-Lock Mutual Exclusion:** Backend applies a database row-level lock on the handover record so Collector's `Cancel Handover`, Admin reassignment/redirect, and Technician's `Confirm Receipt` can never collide. Once confirmed, items become permanently read-only **`Handed Over`** (`HANDOVER_SUBMITTED → INSPECTING`) with **no `Disputed` state**.
- **What Happens Next (System Outputs):**
  - Handover `HND-xxx` created as `AWAITING`, items move to `HANDOVER_SUBMITTED` (`Handed Over`), `HANDOVER_SUBMITTED` logged, and assigned Technician receives an In-App notification.
  - On cancel: `HND-xxx` flips to `CANCELLED`, items return to editable `RECEIVED`, and `HANDOVER_CANCELLED` is logged.

---

## Phase 6: Collector Deposit Stake, Auto-Replenishment, Weekly Evaluation & Cash Payouts

### 6.1 Shift Earnings, Stake Auto-Replenish & Weekly Evaluation *(Ops Points & Payouts)*
- **Purpose:** Rewards Collectors fairly for staffing booths, automatically recovers Virtual Deposit Stake deficits from future work, and discourages leaving weekly slots empty.
- **How It Works (Step-by-Step):**
  1. Upon shift completion, the system awards **`+30 pts`** (1st completed shift of the week) or **`+20 pts`** (2nd–3rd completed shifts of the week; max `70 pts/week`).
  2. If **`deposit_stake_pts < 75`**, earned points **first refill `deposit_stake_pts` up to `75`** (un-redeemable), and only the **excess** credits to redeemable **`ops_points_balance`**.
  3. Every **Sunday at `23:59 MYT`**, the system automatically runs the Weekly Attendance Evaluation against Saturday `23:59 MYT`'s `empty_slots_at_lock` snapshot.
- **Requirements & Inputs:** Automated system calculations; read-only view for Collector.
- **Rules, Limits & Edge Cases:**
  - **Stake Auto-Replenishment Example:**
    - Collector starts with `deposit_stake_pts = 75`, gets 1 `NO_SHOW` (`-25` → stake = `50`, claim cap = `2` slots/wk).
    - Collector completes 1st shift (`+30 pts`): **`+25 pts`** logs as **Stake Top-Up** (`deposit_stake_pts: 50 → 75`, un-redeemable) and **`+5 pts` (`RM 5.00`)** logs as **Shift Reward** in redeemable `ops_points_balance`.
    - If stake hits **`0`** (`< 25`), claim cap is `0` slots — Collector must request an **Admin Stake Reset to `75`** (unless they still have an already-claimed shift, in which case completing it credits `+30` into stake `0 → 30`, unlocking `1` claimable slot).
  - **Weekly Empty-Slot Miss (`-10 pts` from earned `ops_points_balance`, floor `0`):** **No manual leave/MC/holiday exemptions exist.** Deducted ONLY when ALL 5 conditions hold:
    1. `empty_slots_at_lock > 0`
    2. `account_age_days >= collector_grace_days` (default **`28 days`**, editable by Admin)
    3. Collector had **no `NO_SHOW`** during the week
    4. Collector worked **`0` shifts** during the week
    5. Collector worked **`< 3` shifts** in the previous 4 weeks
- **What Happens Next (System Outputs):**
  - Ledger posts clear split entries (**Stake Top-Up** vs. **Shift Reward**) using canonical double-entry accounts (`SYSTEM_OPS_POOL` / `STAFF_OPS_POINTS`), or logs `WEEKLY_MISS` (`-10`).

### 6.2 Self-Service Cash Payouts *(Ops Points & Payouts)*
- **Purpose:** Lets Active and Deactivated Collectors withdraw their earned `ops_points_balance` as cash at `1 pt = RM 1.00`.
- **How It Works (Step-by-Step):**
  1. Collector opens **Ops Points & Payouts** and enters a payout amount (`> 0` and `<= ops_points_balance`).
  2. Collector confirms redemption; system validates balance under a row lock, deducts `ops_points_balance`, and issues payout receipt **`PAY-xxxx`** with status **`PAID`**.
- **Requirements & Inputs:** Numeric amount (`0 < amount <= ops_points_balance`, up to 2 decimals).
- **Rules, Limits & Edge Cases:**
  - Virtual `deposit_stake_pts` can **never** be withdrawn.
  - **Deactivated Collectors** retain login strictly to withdraw remaining earned `ops_points_balance` (read-only history once earned balance hits `0`).
  - No Collector reward catalog.
- **What Happens Next (System Outputs):**
  - Double-entry payout posted (`STAFF_OPS_POINTS → PAYOUT_DISBURSED`), `PAY-xxxx` generated with status **`PAID`**, and `OPS_POINTS_REDEEMED` logged.

---

# Section 4: Role 3 — Technician

**Who Uses It:** Admin-invited technical lab staff who own every accepted e-waste item from handover confirmation through weighing, data wiping, optional repair, 5-material recycling sorting, and irreversible batch handover to an Authorized 3rd Party Recycler.

**Account Type:** Staff-Only Account (`INVITED` → self-activated `ACTIVE` → `DEACTIVATED` → Admin-reactivatable `ACTIVE`; zero Campus User features; zero User Strikes; `1 pt = RM 1.00` Cash Payouts).

**Main Screens (Strictly 4 Main Pages — No Standalone Repair Page):**
1. **Unified Workbench** *(Filter by stage: `All Open`, `Inspecting`, `Under Repair`, `Awaiting Batch`, `Completed` + risk flags; clicking any item opens full-width **`ItemDetailPage`** with Details & Flow + Audit Log)*
2. **Receive Handover** *(View auto-assigned or Admin-reassigned `AWAITING` handovers and confirm via Review Drawer)*
3. **Recycling Batches** *(3 tabs: **`Ready to Pack`**, **`Pending Admin`**, **`Confirmed`** — scoped strictly to the logged-in Technician's own items/batches; embedded `Create Recycling Batch` panel + Double-Confirmation Modal + E-Receipts)*
4. **Ops Points & Payouts** *(Available balance, double-entry ledger, and `1 pt = RM 1.00` self-service cash payouts — works on Desktop & Mobile for both `ACTIVE` and `DEACTIVATED` Technicians)*

### Phase Flow Diagram

```text
[Phase 1: Review Handover Drawer & Confirm Receipt (SLA Starts)]
        |
        v
[Phase 2: Single-Point Weighing, Read-Only Safety/Size & Data Wipe]
        |
        v
[Phase 3: Inline 3-Step Disposition (Reuse / Dual-Track Repair / 5-Material Recycle) -> Dual Point Settlement]
        |
        v
[Phase 4: Create Batch + handoverPhoto + Double-Confirm -> E-Receipt (RCP-RB-xxx)] -> [Phase 5: Cash Payouts]
```

---

## Phase 1: Receiving & Confirming Handovers

### 1.1 Review Handover Drawer & Confirm Receipt *(Receive Handover)*
- **Purpose:** Lets the assigned Technician verify received physical items cleanly before taking end-to-end ownership and starting the SLA clock.
- **How It Works (Step-by-Step):**
  1. Technician opens **Receive Handover** to see all `AWAITING` handovers (`HND-xxx`) — clearly tagged as **`Collector Handover`** (`origin = COLLECTOR`) vs. **`Admin Reassigned`** (`origin = ADMIN_REASSIGN`, covering Admin 3-Tier transfers), and displaying a **`Pending > 24h`** warning strictly after 24 hours (using authoritative time).
  2. Technician clicks a handover (`Review >`) to open **`HandoverReviewDrawer`**, displaying every item's `APC-XXXXXX`, category, read-only **`size_tier`**, **`is_hazardous` highlight warning** (Fireproof Box), and weight (shown as **`Pending Weighing`** for Collector handovers, or existing bench weight for Tier 2/3 Admin transfers).
  3. Technician ticks each item checkbox (or clicks **`Mark all checked`**) — **no barcode/QR scanning required** — then clicks **`Confirm Receipt (X item(s))`**.
- **Requirements & Inputs:** All items in the handover checked (individually or via `Mark all checked`).
- **Rules, Limits & Edge Cases:**
  - **Row-Lock Mutual Exclusion:** Backend applies a database row-level lock on the handover record to confirm it is still `AWAITING` (protecting against concurrent Collector `Cancel Handover`, Admin reassignment/redirect, and Technician `Confirm Receipt`).
  - **Admin Redirect Allowed While `AWAITING`:** Until the Technician clicks `Confirm Receipt`, Admin may redirect any unconfirmed `AWAITING` handover (`COLLECTOR` or `ADMIN_REASSIGN`) to another `ACTIVE` Technician at any time.
  - **Zero Handover Disputes:** No `Disputed` status or discrepancy queue.
  - **Calendar-Day Dual-Tier SLA Starts / Resets on Confirm:**
    - **Normal (`is_hazardous = false`):** `confirmed_at + normal_sla_hours` (default **`120 hours` / 5 calendar days**, editable by Admin).
    - **Hazardous (`is_hazardous = true`):** `confirmed_at + hazardous_sla_hours` (default **`72 hours` / 3 calendar days**, editable by Admin).
    - *(For Tier 3 `AWAITING_BATCH` Admin transfers, SLA was already settled and is **never** reset.)*
  - Technician becomes the sole end-to-end owner (`Owned Open` = `INSPECTING` + `UNDER_REPAIR` + `AWAITING_BATCH`).
- **What Happens Next (System Outputs):**
  - `HND-xxx` updates to `CONFIRMED`, `confirmed_at` saved; Collector handover items transition `HANDOVER_SUBMITTED → INSPECTING` with `sla_due_at` set; Tier 2 Admin transfer items keep their existing `INSPECTING`/`UNDER_REPAIR` progress with `sla_due_at` reset; Tier 3 Admin transfer items enter the Technician's **`Ready to Pack`** list with SLA untouched; `HANDOVER_CONFIRMED` is logged.

---

## Phase 2: Single-Point Weighing, Read-Only Safety Fields & Data Wipe Compliance

### 2.1 Single-Point Bench Weighing & Data Wipe Compliance *(ItemDetailPage)*
- **Purpose:** Ensures every item has one accurate lab weight and zero customer data leakage before reuse or recycling.
- **How It Works (Step-by-Step):**
  1. Technician opens an item from **Unified Workbench** into the full-width **`ItemDetailPage`**, displaying read-only `category`, **`size_tier`**, `is_hazardous`, and donor label (`Campus User` or **`Anonymous Guest (0 pts)`**).
  2. **Step 1 (Bench Weight):** While `NULL`, weight displays **`Pending Weighing`**. Technician enters the item's bench weight (`> 0 kg`, up to 2 decimal places).
  3. Clicking any workflow action automatically saves edited weight fields first.
  4. **Data Wipe Compliance:**
     - On `INSPECTING`, the read-only summary card may show `Data Wipe: Pending` (for Normal items) or `Exempt` (for Hazardous items).
     - Interactive Data Wipe selection (`DATA_WIPED`, `STORAGE_REMOVED`, `NO_STORAGE`) is completed inline inside the **`SOFTWARE`** repair track or inside **Step 3** before closing any non-hazardous item.
- **Requirements & Inputs:**
  - Bench weight: numeric `> 0 kg` (2-decimal precision).
  - Non-hazardous Data Wipe status before closing: must be **`DATA_WIPED`**, **`STORAGE_REMOVED`**, or **`NO_STORAGE`** (cannot remain `PENDING`).
- **Rules, Limits & Edge Cases:**
  - **First Weight vs. Subsequent Edits:** Entering the **first valid weight** locks `initial_weight_kg = actual_weight_kg` (does **not** log `WEIGHT_EDITED`). Any **subsequent weight edit** while in `INSPECTING` or `UNDER_REPAIR` updates `actual_weight_kg` and logs **`WEIGHT_EDITED` (`Before → After`)**.
  - **Mandatory Before Leaving `INSPECTING`:** Item cannot enter `UNDER_REPAIR`, `REUSED`, or `AWAITING_BATCH` until `actual_weight_kg > 0`.
  - **Locked in `AWAITING_BATCH`:** Weight becomes permanently read-only once an item enters `AWAITING_BATCH`.
  - **Read-Only Fields:** Technician can **never** edit `category`, `size_tier`, or `is_hazardous`.
  - **Hazardous Restrictions:** Hazardous items (`is_hazardous = true`) are **exempt** from data wipe (`EXEMPT` / `NULL`) and have `Start Repair` and `Direct Reuse` disabled — only **`Direct Recycle`** is permitted.
  - **Hard Backend Block:** Non-hazardous items can never finalize disposition while `data_wipe_status === 'PENDING'`.
- **What Happens Next (System Outputs):**
  - Weight & data wipe status saved; subsequent weight edits log `WEIGHT_EDITED`; data wipe changes log `COMPLIANCE_UPDATED`.

---

## Phase 3: Inline 3-Step Disposition, Dual-Track Repair, 5 Materials & Dual Point Settlement

### 3.1 Process Item via Inline 3-Step Flow *(ItemDetailPage)*
- **Purpose:** Guides the Technician cleanly through inspecting, optionally repairing, or sorting an item into 5 recyclable materials while settling both Technician and Campus User points atomically.
- **How It Works (Step-by-Step):**
  1. **Step 1 — Bench Weight (`kg`):** Enter or confirm `actual_weight_kg > 0`.
  2. **Step 2 — Choose Action:**
     - **Direct Reuse** *(Normal only)* → moves to Step 3 (select Data Wipe status + confirm → **`REUSED`**).
     - **Start Repair** *(Normal only)* → moves to Step 3 (explicitly select **`SOFTWARE`** or **`HARDWARE`** track with no pre-selected default → **`UNDER_REPAIR`**, `0` points awarded on start).
     - **Direct Recycle** *(Normal or Hazardous)* → moves to Step 3 (Data Wipe if Normal + enter **5 Recyclable Material Weights** summing to `actual_weight_kg` → **`AWAITING_BATCH`**).
  3. **While in `UNDER_REPAIR` (Dual-Track, Max Once Per Track):**
     - **After 1st track:** Choose **Repaired (`REPAIRED_TO_REUSE` → `REUSED`)**, **Switch to 2nd Track** (marks 1st track done, `0` points), or **BER (`BER_RECYCLE` → `AWAITING_BATCH`)**.
     - **After 2nd track:** Choose **Repaired (`REPAIRED_TO_REUSE` → `REUSED`)** or **BER (`BER_RECYCLE` → `AWAITING_BATCH`)**.
     - Closing as **`BER_RECYCLE`** requires ticking the track inspection confirmation checkbox (*"I completed the [Software/Hardware] track inspection and confirmed this unit is BER"*), confirming Data Wipe, and entering the **5 Recyclable Material Weights**.
- **Requirements & Inputs:**
  - **Fixed 5 Recyclable Materials (`DIRECT_RECYCLE` & `BER_RECYCLE` — No Salvage Parts):**
    1. **`Metals`** (`kg`)
    2. **`Plastics`** (`kg`)
    3. **`PCB`** (`kg`)
    4. **`Batteries`** (`kg`)
    5. **`Other`** (`kg`) — if `Other > 0`, a brief **`other_note`** (`≤ 120` characters) is **mandatory**.
  - All 5 weights must be `≥ 0`, at least one `> 0`, entered **explicitly** (never auto-filling 100% into `Batteries` for hazardous items), and using integer-gram precision (`Math.round(kg × 100)`), their sum **must equal `actual_weight_kg` exactly**.
- **Rules, Limits & Edge Cases:**
  - **No Salvage Parts:** Salvage parts harvesting is not in the system; the 5 materials always sum directly to `actual_weight_kg`.
  - **Anti-Infinite-Loop Repair:** Each repair sub-track (`SOFTWARE`, `HARDWARE`) can run **at most once** per item lifecycle. Closing from `UNDER_REPAIR` marks the active track done and clears `active_repair_track = NULL`.
  - **Single SLA Settlement + Synchronous Dual Point Issuance:** Triggered **at most once per `APC-XXXXXX`** (`sla_evaluated = true`) when first transitioning out of `INSPECTING` / `UNDER_REPAIR` into **`REUSED`** or **`AWAITING_BATCH`**:

| Disposition Path | State Flow | Point Trigger | Tech Ops Points *(On-Time Only; `0` if Overdue)* | Campus User Eco-Points & Reward Points *(Always if Registered; `0` for Guest)* |
| :--- | :--- | :---: | :---: | :--- |
| **`DIRECT_REUSE`** | `INSPECTING → REUSED` | `REUSED` | **`+5 pts`** *(editable)* | `Math.max(1, Math.round(weight_kg × 30))` *(editable)* |
| **`REPAIRED_TO_REUSE`** | `INSPECTING → UNDER_REPAIR → REUSED` | `REUSED` | **`+10 pts`** *(editable)* | `Math.max(1, Math.round(weight_kg × 26))` *(editable)* |
| **`DIRECT_RECYCLE`** | `INSPECTING → AWAITING_BATCH` | `AWAITING_BATCH` | **`+3 pts`** *(editable)* | `Math.max(1, Math.round(weight_kg × 15))` *(editable)* |
| **`BER_RECYCLE`** | `INSPECTING → UNDER_REPAIR → AWAITING_BATCH` | `AWAITING_BATCH` | **`+3 pts`** *(editable; no repair pts)* | `Math.max(1, Math.round(weight_kg × 15))` *(editable)* |

  - **Anonymous Guest Guard:** If `donor_user_id IS NULL`, **skip user point crediting completely** (no `ECO_POINTS_AWARDED` transaction; UI displays `Anonymous Guest (0 pts)`).
- **What Happens Next (System Outputs):**
  - Item transitions to **`REUSED`** (terminal) or **`AWAITING_BATCH`** (weights & 5 materials permanently locked).
  - Tech Ops Points credited to `STAFF_OPS_POINTS` if on-time (`OPS_POINTS_AWARDED`) or `0 pts` logged as `SLA_EVALUATED (OVERDUE)`.
  - For registered Campus Users: equal amount credited to both **Eco-Points** and **Reward Points** (`ECO_POINTS_AWARDED`) + In-App notification sent to user.

---

## Phase 4: Irreversible Recycling Batches, Handover Photo & Auto-Generated E-Receipt

### 4.1 Create & Lock a Recycling Batch *(Recycling Batches)*
- **Purpose:** Groups sorted `AWAITING_BATCH` items for physical handover to an Authorized 3rd Party Recycler, capturing visual proof and generating an immutable Electronic Recycle Receipt for Admin confirmation.
- **How It Works (Step-by-Step):**
  1. Technician opens **Recycling Batches** (3 tabs: **`Ready to Pack`**, **`Pending Admin`**, **`Confirmed`** — showing only the logged-in Technician's own items/batches).
  2. In **`Ready to Pack`**, Technician ticks **`≥ 1`** owned unlocked `AWAITING_BATCH` item (`batch_id IS NULL`).
  3. In the **`Create Recycling Batch`** panel, Technician:
     - Selects an active **`Authorized 3rd Party`** recycler from the dropdown (`REC-001`, etc.).
     - Reviews the read-only auto-summed **5-material weights** and **Total Batch Weight** (no manual weight edits, no monetary/sale fields).
     - Uploads **1 mandatory `handoverPhoto`** (`JPEG/PNG/WebP`, resized `1280px–1600px`, `< 500 KB`, Cloudflare R2).
  4. Technician clicks **`Review Batch`** to open the **Double-Confirmation Modal**, verifies all listed items, recycler snapshot, 5-material totals, and the **`handoverPhoto` preview thumbnail**, ticks the irreversibility checkbox, and clicks **`Lock Batch & Generate Receipt`**.
- **Requirements & Inputs:** `≥ 1` owned unlocked `AWAITING_BATCH` item, active Authorized Recycler (`REC-xxx`), 1 mandatory `handoverPhoto`, and irreversibility checkbox ticked.
- **Rules, Limits & Edge Cases:**
  - **Irreversible Submission:** Once submitted, the batch locks permanently to **`PENDING_ADMIN`** (`batch_id = RB-xxx` set on all included items; immutable item, 5-material, and recycler ID/name snapshots saved). There is **no Reject, Edit, Return, or Unlock** flow.
  - **Auto-Generated E-Receipt:** System synchronously creates **`RCP-RB-xxx`** (stamp **`Pending Admin`**), stored separately from `handoverPhoto`, viewable only by **Technician and Admin**.
- **What Happens Next (System Outputs):**
  - Batch `RB-xxx` created (`PENDING_ADMIN`), `RCP-RB-xxx` generated, `BATCH_SUBMITTED` logged, and Admin receives an In-App notification to review and confirm.

---

## Phase 5: Ops Points & Self-Service Cash Payouts

### 5.1 View Ledger & Redeem Earned Ops Points *(Ops Points & Payouts)*
- **Purpose:** Lets Active and Deactivated Technicians track their earned SLA points and withdraw cash at `1 pt = RM 1.00`.
- **How It Works (Step-by-Step):**
  1. Technician opens **Ops Points & Payouts** (works cleanly on both Desktop and Mobile, scoped strictly to the logged-in Technician's ledger entries).
  2. Reviews Available Balance, Total Earned, Total Redeemed, and double-entry transaction history (`SYSTEM_OPS_POOL` / `STAFF_OPS_POINTS` / `PAYOUT_DISBURSED`).
  3. Enters withdrawal amount (`0 < amount <= balance`, max 2 decimals) and confirms payout.
- **Requirements & Inputs:** Numeric amount (`0 < amount <= ops_points_balance`).
- **Rules, Limits & Edge Cases:**
  - Row-locked validation ensures balance never drops below `0`.
  - **Deactivated Technicians** can still log in strictly to `Ops Points & Payouts` to withdraw remaining balance (read-only history/`PAY-xxxx` once balance reaches `0`).
- **What Happens Next (System Outputs):**
  - Payout **`PAY-xxxx`** created immediately with status **`PAID`**, `STAFF_OPS_POINTS → PAYOUT_DISBURSED` posted, and `OPS_POINTS_REDEEMED` logged.

---

# Section 5: Role 4 — Admin

**Who Uses It:** Campus Sustainability / Operations Managers governing staff accounts, booth coverage, Technician workloads, recycling compliance, digital rewards, system settings, and environmental impact reporting.

**Account Type:** Staff-Only Account (Full governance & configuration access; zero Campus User features; zero User Strikes).

**Main Screens:**
1. **Executive Dashboard** (Operational alerts, weekly slot coverage, pending batches, impact KPIs — zero DOE or monetary revenue widgets)
2. **Accounts & Moderation** *(+ Account Detail)* (Invite staff, Deactivate/Reactivate staff, Collector Deposit Stake Reset, Campus User Unsuspend & Manual Ban with Passkey Gate)
3. **Schedule Oversight** (Weekly Mon/Wed/Fri 6-slot roster, Mon–Sat Drop Request review, Sun+ Emergency Override & Slot Closure)
4. **Operations & Audits** *(3 Tabs)*:
   - Tab 1: **Tech Workload** (3-Tier Item Reassignment across `HANDOVER_SUBMITTED`, `INSPECTING`/`UNDER_REPAIR`, and unlocked `AWAITING_BATCH`)
   - Tab 2: **Recycling Batches** (`Pending Admin` & `Confirmed` batches — `Confirm Recycle` ONLY)
   - Tab 3: **Audit Logs & `COL-15` Rejections** (Immutable audit trail + dedicated Non-E-Waste Rejections viewer with photo proof)
5. **Rewards & Ledger** (Digital Voucher/Pass Catalog CRUD + read-only Points & Staff Payout Oversight)
6. **Environmental Impact & Reports** (Category, Size Tier, Hazardous count, `kg` Reused [with Repaired sub-breakdown] vs. Recycled, 5-material recovery totals, strictly **`PDF-Only`** export — never CSV or HTML; Audit Logs CSV remains separate in `Operations & Audits`)
7. **System Settings & Rates** (Editable User weight rates, Tech Ops rates, Tech SLA hours, Collector rates & grace days, Authorized Recyclers list)
8. **Notifications & Admin Guide**

### Phase Flow Diagram

```text
[Phase 1: Provision Staff & Configure Settings] -> [Phase 2: Mon-Sat Drop Review & Sun+ Emergency Closure]
                                                                              |
[Phase 5: Confirm Recycle, Digital Catalog & Reports] <-- [Phase 4: Stake Reset, Unsuspend & Ban] <-- [Phase 3: 3-Tier Reassign & Audits]
```

---

## Phase 1: Staff Provisioning, Lifecycle, Deactivation Guards & System Configuration

### 1.1 Invite, Deactivate & Reactivate Staff Accounts *(Accounts & Moderation)*
- **Purpose:** Controls staff access cleanly while ensuring no items, shifts, or batches are ever left orphaned when a staff member leaves.
- **How It Works (Step-by-Step):**
  1. **Invite Staff:** Admin clicks **`+ Invite Account`**, selects a staff role (**`Collector`**, **`Technician`**, or **`Admin`** — Campus Users are never created here), enters Name & personal/work Email, and sends **Auth Email #3 (Staff Account Invite)**. Inviting another **`Admin`** strictly requires the **Admin Passkey Gate** (5 failed attempts → 30-minute lockout); inviting a **`Collector`** or **`Technician`** does **not** require a passkey.
  2. Staff member opens the invite email within **24 hours** and sets their password to self-activate (`INVITED → ACTIVE`). Admin **cannot** activate on their behalf, and there is **no manual Revoke Invite button** (unactivated links auto-expire after **24 hours**; Admin can click `Resend Invite`).
  3. **Deactivate Staff:** Admin opens an `ACTIVE` staff member's profile and clicks **`Deactivate`** (protected by the Admin Passkey Gate). The system checks all deactivation guards before allowing deactivation.
  4. **Reactivate Staff:** Admin opens a `DEACTIVATED` staff profile and clicks **`Reactivate`** (`DEACTIVATED → ACTIVE`, logged as `ACCOUNT_REACTIVATED`).
- **Requirements & Inputs:**
  - Invite: Staff Role (`Collector` / `Technician` / `Admin`), Name, valid personal/work Email (+ valid **Admin Passkey** strictly when `role === 'ADMIN'`).
  - Deactivate: Admin Passkey + mandatory reason.
- **Rules, Limits & Edge Cases:**
  - **Pre-Passkey Validation Order (Admin Invite):** Email format validation and duplicate-email checks **must fail before** consuming any Admin passkey attempt.
  - New **Collectors** automatically start with **`75 pts` virtual `deposit_stake_pts`** (un-redeemable, separate from `ops_points_balance`). All staff accounts have `strike_count IS NULL`.
  - **Technician Deactivation Guards (All 4 Must Pass):**
    1. `≥ 1` other `ACTIVE` Technician exists.
    2. Own `Owned Open` items (`INSPECTING`, `UNDER_REPAIR`, `AWAITING_BATCH`) == `0` *(clear via 3-Tier Reassignment)*.
    3. Own `PENDING_ADMIN` batches == `0` *(Admin confirms them directly to clear)*.
    4. Assigned `AWAITING` handovers == `0` *(covering **both** `COLLECTOR` and `ADMIN_REASSIGN` origins across Tiers 1–3; clear by redirecting/re-assigning to another active Technician or awaiting confirmation)*.
  - **Collector Deactivation Guards (All 4 Must Pass):**
    1. `0` Active Shift (`OPEN` / `PAUSED`).
    2. `0` Upcoming Claimed Shifts (across all weeks).
    3. `0` Pending Handover Items (collected `RECEIVED` items not yet submitted).
    4. `0` `AWAITING` handovers remaining.
- **What Happens Next (System Outputs):**
  - Invite email sent (24h expiry); deactivation switches account to `DEACTIVATED` (retaining `Ops Points & Payouts`-only login); logs `ACCOUNT_INVITED`, `ACCOUNT_DEACTIVATED`, or `ACCOUNT_REACTIVATED`.

### 1.2 Manage System Settings & Authorized Recyclers *(System Settings & Rates)*
- **Purpose:** Centralizes all operational rates, SLA thresholds, and approved recyclers, so policies can be updated without code changes.
- **How It Works (Step-by-Step):**
  1. Admin opens **System Settings & Rates**, edits desired values, previews changes, and clicks **`Publish Settings`**.
  2. Under **Authorized 3rd Party Recyclers**, Admin can **Add** new recyclers (`REC-xxx`) or **Delete** obsolete ones.
- **Requirements & Inputs (All Editable Settings & Locked Defaults):**
  - **Campus User Weight Rates (`pts/kg`):** Direct Reuse = `30`, Repaired to Reuse = `26`, Recycle = `15` (whole integer, min `1 pt`).
  - **Technician Ops Points (`pts/item`, on-time only):** Repaired to Reuse = `+10`, Direct Reuse = `+5`, Recycle = `+3`.
  - **Technician SLA Hours:** Normal = `120h` (5 calendar days), Hazardous = `72h` (3 calendar days).
  - **Collector Shift Rates & Grace Period:** 1st slot/wk = `+30`, Extra slots/wk = `+20`, `NO_SHOW` stake penalty = `-25`, Weekly empty-slot miss = `-10` (`< 3` duties in prev 4 weeks), New Collector grace period = **`28 days`** (editable).
  - **Authorized 3rd Party Recyclers (`REC-xxx`):** Recycler Name, Registration/Contact info.
  - **Booth Schedule:** Days & hours (`Mon/Wed/Fri · 09:00–11:00 & 15:00–17:00 MYT`) and Venue are **fixed**.
  - **Booth Guide / Collection Guide SOP:** Static & hardcoded operational guidance.
- **Rules, Limits & Edge Cases:**
  - **Soft-Delete Recyclers:** Deleting an Authorized Recycler sets **`is_active = false`** (hides it from new Technician batch dropdowns) rather than hard-deleting it, preserving all historical batches and E-Receipts cleanly.
  - **No Collector Leave Exemptions:** There is no setting or queue for Collector MC/holiday/exam leave exemptions.
- **What Happens Next (System Outputs):**
  - Updated settings apply to subsequent evaluations/dispositions (never retroactively altering already-settled ledger entries); logged to `audit_logs`.

---

## Phase 2: Weekly Roster Governance, Drop Requests & Emergency Slot Closure

### 2.1 Review Mon–Sat Drop Requests & Sun+ Emergency Overrides *(Schedule Oversight)*
- **Purpose:** Keeps weekly booth slots staffed and ensures booked Campus Users are notified immediately whenever an unexpected booth closure occurs.
- **How It Works (Step-by-Step):**
  1. **Mon–Sat (Pre-Lock):** Admin views `PENDING_DROP` slots and chooses one of 3 actions:
     - **Approve & Reassign** to an available backup Collector (`0` points change).
     - **Approve & Release** slot back to `UNCLAIMED` (`0` points change).
     - **Reject Drop Request** (slot stays assigned to original Collector + In-App notification).
  2. **Sun `00:00 MYT` Onward (Locked Week — Emergency Override):** Drop requests are disabled. If a Collector has an emergency offline, Admin opens the slot and either **Reassigns a Backup Collector** OR **Manually Closes the Slot** (`TEMPORARILY_CLOSED`).
  3. Admin also receives automatic In-App alerts whenever a booth auto-closes at `T-30` (`08:30`/`14:30`) or `T+15` (`09:15`/`15:15`).
- **Requirements & Inputs:** Backup Collector selection (for reassign) or mandatory reason (for emergency closure / drop rejection).
- **Rules, Limits & Edge Cases:**
  - Unstaffed slots are always stored as **`TEMPORARILY_CLOSED`** (never deleted).
  - Any emergency or auto slot closure cancels all affected Priority bookings (`B001`–`B005`) with **`0` user strikes** and immediately dispatches **Email #4 (Urgent Booth Closure) + In-App notification** to all affected booked users.
- **What Happens Next (System Outputs):**
  - Slot status updates, audit event logged (`DROP_APPROVED`, `DROP_REJECTED`, `SLOT_REASSIGNED`, or `BOOTH_EMERGENCY_CLOSED`), and notifications/Email #4 sent.

---

## Phase 3: Live Operations Monitoring, 3-Tier Technician Reassignment & Audit / Rejection Oversight

### 3.1 3-Tier Reassignment of Technician Items *(Operations & Audits → Tech Workload)*
- **Purpose:** Allows Admin to rebalance Technician workload or clear a Technician's queue prior to deactivation without losing progress or breaking SLA fairness.
- **How It Works (Step-by-Step):**
  1. Admin opens **Operations & Audits → Tech Workload** and selects either whole `AWAITING` handover(s) **or** one or more individual owned items from a Technician *(mixing whole handovers and individual items in a single reassignment submission is prevented)*.
  2. Admin clicks **`Reassign`**, picks a receiving **`ACTIVE` Technician**, enters a mandatory reason, and confirms.
- **Requirements & Inputs:** Target `ACTIVE` Technician (`!= current owner`) and mandatory reason text.
- **Rules, Limits & Edge Cases (Exact 3 Tiers — All Routed Through Receiving Technician's `Receive Handover`):**
  1. **Tier 1 — Unconfirmed `AWAITING` Handovers (`COLLECTOR` or `ADMIN_REASSIGN`):** Admin can redirect any unconfirmed `AWAITING` handover (`HND-xxx`) to another `ACTIVE` Technician's **`Receive Handover`** queue at any time (for Collector handovers, SLA has not started yet and starts on `Confirm Receipt`).
  2. **Tier 2 — `INSPECTING` / `UNDER_REPAIR` (SLA Unsettled):** Creates an `AWAITING` transfer handover (`origin = ADMIN_REASSIGN`, bundling items from the same previous Technician even across shifts) in the receiving Technician's **`Receive Handover`** queue, clearing `owner_tech_id = NULL` and **pausing `sla_due_at = NULL`** while pending. Upon **`Confirm Receipt`**, `owner_tech_id` transfers to the receiving Technician, **preserving current status, bench weight, data wipe status, and repair track progress without rollback**, and **resetting `sla_due_at = confirmed_at + normal_sla_hours` (Normal) or `+ hazardous_sla_hours` (Hazardous)**.
  3. **Tier 3 — Unlocked `AWAITING_BATCH` (`batch_id IS NULL`, SLA Already Settled):** Creates an `AWAITING` transfer handover (`origin = ADMIN_REASSIGN`) in the receiving Technician's **`Receive Handover`** queue (`owner_tech_id = NULL` while pending). Upon **`Confirm Receipt`**, items move into the receiving Technician's **`Ready to Pack`** list for batching; **never resets or re-evaluates SLA** and never awards duplicate points (`disposed_by_tech_id` remains the original Technician).
  4. **Locked Items (`batch_id IS NOT NULL`):** Cannot be reassigned once locked in a `PENDING_ADMIN` or `CONFIRMED` recycling batch.
  5. **`Tech Workload` UI Display & Selection Rules:**
     - Pending `AWAITING` handovers clearly distinguish **`Collector Handover`** vs. **`Admin Reassigned`** and display **`Pending > 24h`** strictly after 24 hours (using authoritative time).
     - `AWAITING_BATCH` items display **`SLA Settled`** (instead of an active SLA timer).
     - Locked `PENDING_ADMIN` items are collapsed into whole-batch **`RB-xxx`** rows labeled **`Pending Confirmation`** with a direct link to the **`Recycling Batches`** tab.
     - Whole `AWAITING` handovers and individual owned items cannot be mixed in a single reassignment submission.
- **What Happens Next (System Outputs):**
  - Transfer handover (`HND-xxx`, `AWAITING`) appears in the receiving Technician's **`Receive Handover`** queue, `owner_tech_id` clears (and `sla_due_at` pauses for Tier 2) until confirmed, `ITEM_REASSIGNED` is logged to `audit_logs`, and the receiving Technician receives an In-App alert.

### 3.2 Inspect Immutable Audit Logs & `COL-15` Rejections *(Operations & Audits → Audit Logs)*
- **Purpose:** Provides full end-to-end accountability across all roles, including counter rejections, weight edits, stake resets, and batch confirmations.
- **How It Works (Step-by-Step):**
  1. Admin filters immutable audit logs by Actor Role, Event Type, Date, Account, or Record ID (`APC-XXXXXX`, `SLT-XXXX`, `HND-xxx`, `RB-xxx`, `REJ-xxxx`, `PAY-xxxx`) and can export filtered rows to CSV.
  2. In the **`COL-15` Rejections** view, Admin inspects all non-e-waste rejections logged across Priority, Normal Queue, and Direct Walk-In visitors (showing `REJ-xxxx`, visitor type, Rejection Reason, Notes, and mandatory 1 evidence photo).
- **Requirements & Inputs:** Filter/search controls (strictly read-only).
- **Rules, Limits & Edge Cases:**
  - Audit logs are **append-only and immutable** (no edit or delete).
  - `COL-15` rejections never issue strikes and never credit points.
  - Zero Handover Discrepancy/Dispute Queue exists.
- **What Happens Next (System Outputs):** Read-only inspection and optional CSV export.

---

## Phase 4: Collector Stake Reset, Campus User Unsuspend & Manual Ban

### 4.1 Reset Collector Deposit Stake (`0 → 75`) *(Accounts & Moderation)*
- **Purpose:** Allows Admin to restore a locked Collector's shift-claiming ability after reviewing repeated no-shows offline.
- **How It Works (Step-by-Step):**
  1. When a Collector's `deposit_stake_pts` drops to **`0` (`< 25`)**, their account is flagged in **Accounts & Moderation** as claim-locked.
  2. After the Collector explains offline, Admin opens their Account Detail, clicks **`Reset Deposit Stake to 75`**, enters a mandatory reason, and confirms.
- **Requirements & Inputs:** Mandatory reason; only enabled when `deposit_stake_pts < 25` (`0`).
- **Rules, Limits & Edge Cases:**
  - Resets virtual `deposit_stake_pts` to **`75`** (restoring max 3 slots/week claim cap). Never touches cashable `ops_points_balance`.
- **What Happens Next (System Outputs):**
  - `deposit_stake_pts` set to `75`, `STAKE_RESET` logged to `audit_logs`, and Collector receives an In-App notification.

### 4.2 Unsuspend Frozen Campus Users & Manual Permanent Ban *(Accounts & Moderation)*
- **Purpose:** Lets Admin lift Strike 3 / Strike 4 suspensions after speaking with a student, or permanently ban abusive accounts behind a high-security Passkey Gate.
- **How It Works (Step-by-Step):**
  1. **Unsuspend (`SUSPENDED → ACTIVE`):** Admin opens a Strike-3 or Strike-4 `SUSPENDED` Campus User, clicks **`Unsuspend Account`**, enters a mandatory note, and confirms.
  2. **Manual Permanent Ban (`ACTIVE / SUSPENDED → BANNED`):** For severe abuse, Admin clicks **`Permanent Ban`**, selects a ban reason, enters the **Admin Passkey**, and confirms.
- **Requirements & Inputs:**
  - Unsuspend: mandatory Admin note.
  - Manual Permanent Ban: Ban Reason + valid **Admin Passkey** (max 5 failed attempts → 30-minute lockout).
- **Rules, Limits & Edge Cases:**
  - **Zero Manual Strike Waiving:** Admin can **never** edit, delete, or waive Campus User strikes.
  - **Expiry Reset on Unsuspend:** Lifting a Strike 3 or Strike 4 suspension keeps `strike_count` at **`3`** or **`4`**, resumes the strike clock, and sets **`strikes_expire_at = unsuspend_date + 6 months`** (if the user completes 6 clean months, all strikes clear to `0`).
  - **Manual Ban Permanence:** Permanently blocks website login (same as Strike 5 `BANNED`).
- **What Happens Next (System Outputs):**
  - User status updates (`ACTIVE` or `BANNED`), `strikes_expire_at` updated on unsuspend, audit event logged (`ACCOUNT_UNSUSPENDED` / `ACCOUNT_BANNED`), and In-App notification sent (on unsuspend).

---

## Phase 5: Recycling Batch Confirmation (`Confirm Recycle` Only), Digital Rewards Catalog & Reports

### 5.1 Confirm Recycling Batches — Maker-Checker *(Operations & Audits → Recycling Batches)*
- **Purpose:** Provides independent second-person verification that sorted e-waste was handed over to an Authorized 3rd Party Recycler before marking items permanently recycled.
- **How It Works (Step-by-Step):**
  1. Admin opens **Operations & Audits → Recycling Batches** and selects a **`PENDING_ADMIN`** batch (`RB-xxx`).
  2. Admin reviews the **Authorized 3rd Party Recycler snapshot (`REC-xxx` + name)**, list of included `APC-XXXXXX` items, auto-summed **5-material weights** (`Metals`, `Plastics`, `PCB`, `Batteries`, `Other` + `other_note`), **Total Batch Weight**, uploaded **`handoverPhoto`**, and system-generated **Electronic Recycle Receipt (`RCP-RB-xxx`)**.
  3. Admin ticks the verification checkbox and clicks the sole action button: **`Confirm Recycle`**.
- **Requirements & Inputs:** Verification checkbox ticked; **`admin.id != batch.tech_id`** (maker-checker separation).
- **Rules, Limits & Edge Cases:**
  - **`Confirm Recycle` ONLY:** There is **no Reject, Return, Revise, or Unlock** button and **zero monetary/sale amount fields**.
  - **Zero DOE Filings:** No DOE manifest upload or disposal cost entry exists.
  - No duplicate Eco-Points or Tech Ops Points are awarded at confirmation (points were already settled at `AWAITING_BATCH`).
- **What Happens Next (System Outputs):**
  - Batch `RB-xxx` and E-Receipt `RCP-RB-xxx` stamp update to **`CONFIRMED`**, all linked items transition `AWAITING_BATCH → RECYCLED` (terminal state, exiting Technician's `Owned Open` count, retaining `batch_id`), `BATCH_CONFIRMED` logged, and Technician receives an In-App notification.

### 5.2 Manage Digital Rewards Catalog & Oversight *(Rewards & Ledger)*
- **Purpose:** Lets Admin create and manage digital campus vouchers/passes and audit campus point activity and staff cash payouts (`PAY-xxxx`).
- **How It Works (Step-by-Step):**
  1. Under **Rewards Catalog**, Admin creates, edits, or deactivates **digital vouchers & passes** (e.g., Cafeteria Voucher, Bookshop Voucher, Workshop Pass) by setting Name, Type, Point Cost (in Reward Points), Stock Quantity, Validity/Expiry rules, and Active/Inactive status.
  2. Under **Points & Payout Oversight**, Admin views read-only Campus User Eco-Point/Reward-Point credits, voucher redemptions, and Collector/Technician cash payouts (`PAY-xxxx`, status **`PAID`**).
- **Requirements & Inputs:** Voucher Name, Category (`Cafeteria Voucher` / `Bookshop Voucher` / `Workshop Pass` / `Digital Voucher`), Reward Point Cost (`> 0`), Stock (`>= 0`), Validity duration / Expiry Date.
- **Rules, Limits & Edge Cases:**
  - **Digital Vouchers Only:** No physical merchandise and **no Admin pickup QR verification screen** (vouchers are redeemed directly at campus vendors/organizations).
  - Read-only ledger: Admin cannot manually adjust point balances or withdraw staff cash payouts.
- **What Happens Next (System Outputs):** Active vouchers appear immediately in Campus User's **Rewards** catalog; catalog changes are logged to `audit_logs`.

### 5.3 Environmental Impact & Reports *(Environmental Impact & Reports & Export — Strictly `PDF-Only`)*
- **Purpose:** Gives university management accurate, exportable sustainability reports on campus e-waste recovery.
- **How It Works (Step-by-Step):**
  1. Admin selects a reporting period (**`Monthly`**, **`Yearly`**, **`Custom Range`**, **`All-Time`**, or frontend **`Weekly`** which maps to `Custom` with explicit start/end dates) to view charts, KPIs, and breakdowns, and exports printable **`PDF-Only`** summaries (`Preview A4 PDF` / `Print / Save PDF`).
- **Requirements & Inputs:** Period filter (`Monthly` / `Yearly` / `Custom Range` / `All-Time`, plus frontend `Weekly` mapped to `Custom` with explicit start/end dates).
- **Rules, Limits & Edge Cases:**
  - **Strictly `PDF-Only` Export:** Environmental Impact & Reports supports **PDF exports only** (never CSV or HTML exports; Audit Logs CSV export remains separate inside `Operations & Audits`).
  - **Canonical Outcomes Only:** Reports group processed e-waste strictly into **`REUSED`** *(displaying **`Direct Reuse`** and **`Repaired`** as sub-breakdowns inside `REUSED`)* and **`RECYCLED`** *(including the **5 recyclable materials**: `Metals`, `Plastics`, `PCB`, `Batteries`, `Other`)*. No `Not Accepted` disposition outcome and **zero monetary revenue metrics**.
  - **Required Report Dimensions:** Total items & actual `kg` **Reused vs. Recycled**, breakdown by **9 Categories**, **3 Size Tiers**, **Hazardous item count**, **5 Recyclable Material totals (`kg`)**, and consistent CO₂ conversion factor (`1.39 kg CO₂/kg`) across all dashboards and exports.
- **What Happens Next (System Outputs):** Generates on-screen charts and downloadable printable **`PDF-Only`** reports (persisted as immutable `ReportExport` snapshot history).

---

# Section 6: Teammate Handoff & Shared Reference Tables (Cross-Role Contracts)

## 6.1 Shared ID Formats Table

Every frontend screen, API endpoint, and database record must use these exact ID formats consistently across all 4 roles:

| Entity | Canonical ID Format | Example | Created By | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Account (All Roles)** | `ACC-YYYY-XXXXXX` | `ACC-2026-040118` | System (on Sign-Up / Invite) | Primary human-readable account code alongside DB UUID (`user_id`). |
| **Booth Slot** | `SLT-XXXX` | `SLT-5201` | System (weekly 6-slot generator) | Mon/Wed/Fri, `09:00–11:00` & `15:00–17:00 MYT`. |
| **Priority Booking** | `BKG-YYYY-XXX` | `BKG-2026-001` | Campus User | Max 1 active booking per user; max 5 per slot. |
| **Priority Queue Ticket** | `B001`–`B005` | `B001` | System (on Booking) | Strictly sequential `B001` through `B005` per slot. |
| **Normal Queue Ticket** | `Qxxx` | `Q001`, `Q017` | System (on Walk-In Check-In) | Used for Registered Walk-Ins and Anonymous Guests. |
| **Declared Booking Item** | `DEC-xxx` | `DEC-101` | Campus User (at Pre-Booking) | `1`–`5` declared items per Priority booking. |
| **Accepted E-Waste Item** | `APC-XXXXXX` | `APC-000151` | Collector (`COL-16`) | Printed on plain-text physical tag label; used across all 4 roles. |
| **Non-E-Waste Rejection** | `REJ-xxxx` | `REJ-0001` | Collector (`COL-15`) | Logs Reason + Notes + 1 photo; `0` strikes, `0` points. |
| **Shift / Transfer Handover** | `HND-xxx` | `HND-203` | Collector or Admin | Bundles Collector shift items (2 boxes) to an auto-assigned Technician (`COLLECTOR`), or Admin 3-Tier reassigned items to a target Technician (`ADMIN_REASSIGN`). |
| **Authorized Recycler** | `REC-xxx` | `REC-001` | Admin (System Settings) | Soft-deleted (`is_active = false`) to preserve history. |
| **Recycling Batch** | `RB-xxx` | `RB-005` | Technician (Create Batch) | Irreversible upon submission; locks included `APC-XXXXXX` items. |
| **Electronic Recycle Receipt** | `RCP-RB-xxx` | `RCP-RB-005` | System (on Batch Submit) | Private to Admin & Technician; separate from `handoverPhoto`. |
| **Reward Catalog Item** | `RWD-XXXX` | `RWD-0001` | Admin (Rewards Catalog) | Digital vouchers & passes only. |
| **Issued Digital Voucher** | `VCH-XXXXX` | `VCH-00482` | System (on User Redemption) | Issued instantly as `ACTIVE` with `expires_at` date; vendor-scanned. |
| **Staff Cash Payout** | `PAY-xxxx` | `PAY-0012` | Collector / Technician | `1 pt = RM 1.00`; immediate status **`PAID`**. |
| **Audit Log Entry** | `LOG-xxxx` | `LOG-1001` | System | Immutable append-only audit trail. |
| **Report Export** | `RPT-xxxx` | `RPT-0001` | System (on PDF Export) | Immutable `PDF-Only` Environmental Impact export snapshot (`Monthly` / `Yearly` / `Custom` / `All-Time`). |

---

## 6.2 Shared Master Lists

### 9 Canonical E-Waste Item Categories *(Used identically by Campus User, Collector, Technician & Admin)*
1. `Laptop`
2. `Phone / Tablet`
3. `Battery / Powerbank`
4. `Charger / Cable`
5. `Audio / Accessory`
6. `Peripheral`
7. `Monitor`
8. `Desktop`
9. `E-Waste / Metal`

### 3 Canonical Item Size Tiers *(Propagated end-to-end across all 4 roles)*
1. **`Small`** — `≤ 10 × 10 cm`
2. **`Medium`** — `≤ 30 × 30 cm`
3. **`Large`** — `> 30 × 30 cm`

### 5 Canonical Recyclable Materials *(Technician sorting + Admin Batch & Impact Reports)*
1. **`Metals`** (`kg`)
2. **`Plastics`** (`kg`)
3. **`PCB`** (`kg` — Circuit Boards)
4. **`Batteries`** (`kg`)
5. **`Other`** (`kg` — requires `other_note ≤ 120 chars` whenever `Other > 0`)

### 6 Collector Non-E-Waste Rejection Reasons (`COL-15`)
1. `Household plastic / packaging`
2. `Cardboard / paper box`
3. `General household trash`
4. `Non-electronic glass / metal`
5. `Liquid / chemical container`
6. `Other non-e-waste`

---

## 6.3 Canonical Status Lifecycle Tables

### 1. Staff Account Status (`Admin`, `Collector`, `Technician`)
| Status | Plain-English Meaning |
| :--- | :--- |
| `INVITED` | Created by Admin; awaiting self-activation via 24-hour invite email (does not count toward active coverage). |
| `ACTIVE` | Activated staff member with full role access. |
| `DEACTIVATED` | Offboarded staff; login restricted strictly to `Ops Points & Payouts` (all operational routes return `403`). Reactivatable by Admin. |

### 2. Campus User Account Status
| Status | Plain-English Meaning |
| :--- | :--- |
| `ACTIVE` | Normal standing (`0`–`2` strikes, or `3`–`4` strikes after Admin unsuspend). |
| `SUSPENDED` | Read-only freeze triggered automatically at Strike `3` or Strike `4` (strike clock paused until Admin unsuspends). |
| `BANNED` | Permanent login block triggered automatically at Strike `5` or via Admin Manual Ban (Passkey Gate); never auto-expires. |

### 3. Booth Slot Status (`SLT-XXXX`)
| Status | Plain-English Meaning |
| :--- | :--- |
| `UNCLAIMED` | Open slot during Mon–Sat claiming window; no Collector assigned yet. |
| `CLAIMED` | Staffed by a Collector; awaiting slot day. |
| `PENDING_DROP` | Collector requested a drop during Mon–Sat; awaiting Admin decision. |
| `CONFIRMED` | Collector tapped `Confirm Opening` within `T-120` to `T-30`; awaiting shift start. |
| `OPEN` | Booth live and accepting check-ins (until 2-hour cutoff). |
| `PAUSED` | Temporarily paused mid-shift by Collector (60s skip timer paused). |
| `COMPLETED` | Shift finished after serving remaining queue past the 2-hour cutoff. |
| `TEMPORARILY_CLOSED` | Unstaffed at Sun `00:00` lock, auto-closed on Collector `NO_SHOW` (`T-30`/`T+15`), or closed by Admin Emergency Override. |

### 4. Priority Booking Status (`BKG-YYYY-XXX`)
| Status | Plain-English Meaning |
| :--- | :--- |
| `CONFIRMED` | Active Priority booking holding one of `B001`–`B005`. |
| `COMPLETED` | Visitor completed counter drop-off. |
| `CANCELLED` | Cancelled by user (free before `23:59`, or `+1 Strike` late cancel) or auto-cancelled with `0` strikes on booth closure. |
| `NO_SHOW` | Visitor missed `3/3` calls at the booth (`+1 Strike`). |

### 5. Declared Booking Item Status (`DEC-xxx`)
| Status | Plain-English Meaning |
| :--- | :--- |
| `PENDING` | Declared at booking; awaiting counter check by Collector. |
| `ACCEPTED` | Verified as e-waste and logged under an `APC-XXXXXX` item. |
| `REJECTED` | Identified as non-e-waste and logged under a `REJ-xxxx` rejection. |
| `MISSING` | Marked `Not Brought` by Collector at the counter (no photo needed). |

### 6. Live Queue Ticket Status (`B001`–`B005` & `Qxxx`)
| Status | Plain-English Meaning |
| :--- | :--- |
| `WAITING` | Waiting in `Up Next` queue. |
| `CALLED` | Currently called to counter (`Now Calling`, 60-second skip lock active). |
| `SKIPPED` | Missed a call (`1/3`, `2/3` Priority or `1/2` Registered) and rotated back into `Up Next`. |
| `SERVING` | Actively being processed on Counter Collection screen. |
| `COMPLETED` | Visit finished cleanly. |
| `NO_SHOW` | Exhausted skip limit (`3/3` Priority) → `+1 Strike` + Normal Queue opt-in pop-up. |
| `EVICTED` | Exhausted walk-in skip limit (`2/2` Registered → `+1 Strike` + 5m cooldown; `1/1` Guest → 5m server-enforced guest-session cooldown). |
| `LEFT` | Visitor voluntarily left the queue (`+1 Strike` if Priority; `0` strikes if Normal Queue). |

### 7. E-Waste Item Status (`APC-XXXXXX`) — Unified Across All 4 Roles
| System Enum | UI Display Label | Plain-English Meaning |
| :--- | :--- | :--- |
| `RECEIVED` | `Received` | Accepted at booth by Collector; editable pre-handover (`weight = NULL`). |
| `HANDOVER_SUBMITTED` | `Handed Over` | Included in an `AWAITING` handover (`HND-xxx`); visible as active status to Campus User. |
| `INSPECTING` | `Inspecting` | Received by Technician; SLA running; awaiting weighing (`Pending Weighing`) & triage *(temporarily pauses `sla_due_at` with `owner_tech_id = NULL` during a pending Tier 2 `ADMIN_REASSIGN` handover)*. |
| `UNDER_REPAIR` | `Under Repair` | Active on Technician's `SOFTWARE` or `HARDWARE` repair track (max once each) *(temporarily pauses `sla_due_at` with `owner_tech_id = NULL` during a pending Tier 2 `ADMIN_REASSIGN` handover)*. |
| `REUSED` | `Reused` | **Terminal State.** Direct Reuse or Repaired to Reuse; points settled. |
| `AWAITING_BATCH` | `Awaiting Batch` | Sorted into 5 materials (weights locked); points settled (**`SLA Settled`** in `Tech Workload`); unlocked items can be transferred via Tier 3 `ADMIN_REASSIGN`, while items locked in a `PENDING_ADMIN` batch collapse into whole-batch `RB-xxx` (**`Pending Confirmation`**) rows. |
| `RECYCLED` | `Recycled` | **Terminal State.** Admin confirmed the recycling batch (`RB-xxx`); workflow complete. |
| *(Separate `REJ-xxxx`)* | `Rejected` | Non-e-waste logged via `COL-15` and handed back (`0` points, `0` strikes). |

### 8. Handover Status (`HND-xxx`)
| Status | Plain-English Meaning |
| :--- | :--- |
| `AWAITING` | Submitted by Collector (`origin = COLLECTOR`, cancellable before confirm) or created by Admin 3-Tier Reassignment (`origin = ADMIN_REASSIGN`); waiting in the target Technician's `Receive Handover` queue. |
| `CONFIRMED` | Confirmed by Technician via Review Drawer (`Mark all checked` + `Confirm Receipt`); Collector items enter `INSPECTING`, while Admin transfer items resume at their existing stage (`INSPECTING`/`UNDER_REPAIR` with fresh SLA, or `AWAITING_BATCH` with SLA untouched). |
| `CANCELLED` | Cancelled before Technician confirmed; Collector handover items unlock back to editable `RECEIVED`. |

### 9. Recycling Batch (`RB-xxx`) & E-Receipt (`RCP-RB-xxx`) Status
| Status | Plain-English Meaning |
| :--- | :--- |
| `PENDING_ADMIN` | Irreversibly locked by Technician with `handoverPhoto` and `RCP-RB-xxx` (`Pending Admin`); waiting for Admin confirmation. |
| `CONFIRMED` | Confirmed by Admin (`Confirm Recycle`); E-Receipt stamped `Confirmed`, linked items become `RECYCLED`. |

### 10. Digital Voucher Redemption Status (`VCH-XXXXX`)
| Status | Plain-English Meaning |
| :--- | :--- |
| `ACTIVE` | Reward Points deducted immediately; digital voucher QR is valid for use at campus vendor until `expires_at`. |
| `EXPIRED` | Past `expires_at` timestamp; no longer valid. |

---

## 6.4 Key Cross-Role Rules Teammates Must Respect ("Do Not Break" Checklist)

1. **Collector NEVER inputs item weight:** `initial_weight_kg` and `actual_weight_kg` always start `NULL` (`Pending Weighing`). Only the Technician records weight, and only subsequent edits (not the first entry) log `WEIGHT_EDITED`.
2. **Technician NEVER edits `category`, `size_tier`, or `is_hazardous`:** These three fields are set once by the Collector and remain strictly read-only downstream (and `size_tier` must propagate through all 4 roles).
3. **Anonymous Guests ALWAYS earn `0` points:** Whenever `donor_user_id IS NULL`, Technician must skip all Eco-Points and Reward Points crediting (never fabricate a fallback ID) and display `Anonymous Guest (0 pts)`.
4. **Eco-Points are NEVER deducted; Reward Points deduct on Redemption ONLY:** Credit both 1:1 on Technician final disposition using `Math.max(1, Math.round(actual_weight_kg × rate))` (`30`/`26`/`15 pts/kg`), and deduct Reward Points only when a Campus User redeems a digital voucher.
5. **No Salvage Parts, No DOE Filings, No Physical Merch Pickup, No Personal Profile QR:** Do not build database tables, forms, or APIs for any of these out-of-scope features.
6. **Same-Form Phone Photo Sync syncs ONLY `pending_photos`:** Never build `/collector/camera`, QR pairing modals, or live form-text syncing; desktop shows static `Phone Sync Ready (Same Account)`, and laptop submission clears `pending_photos`.
7. **Normal Queue 5-item cap counts BOTH Accepted E-Waste and `COL-15` Rejections:** On the 5th processed item, disable `Add Another`, print plain-text `APC-XXXXXX` tags for all accepted items, and complete the visit (unless Empty-Queue Direct Walk-In override is active).
8. **Handovers have ZERO disputes and use Row-Lock Mutual Exclusion:** Always wrap **Admin reassignment/redirect**, **Collector `Cancel Handover`** (`COLLECTOR` origin only; `ADMIN_REASSIGN` returns `403`), and **Technician `Confirm Receipt`** in a database row-level lock so they can never race.
9. **Admin Recycling Batch Review is `Confirm Recycle` ONLY:** Enforce `admin.id != batch.tech_id`; never add batch Reject/Return/Unlock buttons or monetary sale fields; never expose Authorized Recycler names, `handoverPhoto`, or `RCP-RB-xxx` to Campus Users.
10. **Live Queue events NEVER enter `notifications`:** Stream `CALLED`/`SKIPPED`/`EVICTED` live from `queue_tickets` via Supabase Realtime (with polling fallback); DO save `Strike Issued` alerts permanently in `notifications`, and always trigger **Email #4 + In-App** on urgent/auto booth closures.
