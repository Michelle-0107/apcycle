# APCycle v3 REST contract

Generated with `cd frontend && npm run contract` (`frontend/scripts/api-contract.mjs`) from the TypeScript contract and fetch client.

For a same-origin proxy, leave `VITE_API_BASE_URL` empty and proxy `/api/v3/*`, including `/api/v3/events`. For direct cross-subdomain access, set `VITE_API_BASE_URL=https://api.apcycle.tech`. The frontend at `https://apcycle.tech` then uses `https://api.apcycle.tech/api/v3/*` for REST and `https://api.apcycle.tech/api/v3/events` for SSE.

All REST requests and multipart uploads use `credentials: 'include'`. SSE uses `EventSource` with `withCredentials: true`.

For cross-origin requests, allow only explicit frontend origins in CORS. For the hosted deployment, use `allow_origins=["https://apcycle.tech"]` (never `*`), `allow_credentials=True`, `allow_methods=["GET", "POST", "OPTIONS"]` and `allow_headers=["Content-Type"]`. Set session and guest cookies over HTTPS with `Secure`, `HttpOnly` and `SameSite=Lax`.

Identity and role come from the session. Guest tickets use a browser cookie. For signed-out browsers, `GET /api/v3/auth/session` must return `200 OK` with JSON `null` so the frontend can show the landing page or sign-in form without reporting an error.

Send JSON except for multipart uploads. GET parameters use the query string. Success returns 200 JSON or 204 for void.

The mock demo switch and the `VITE_DATA_MODE=hybrid` Demo ON/OFF switch are client-side only and have no backend endpoint. In hybrid mode, Demo ON uses mock data. Demo OFF uses the same `/api/v3/*` REST and SSE contract at `VITE_API_BASE_URL` as `VITE_DATA_MODE=api`.

Error JSON contains message and optionally code, lockedUntil (ISO) and remainingAttempts. This contract uses 400 for missing records (404 equivalent), 403 for sign-in and permission failures (including 401 equivalents) and coded 403 for passkey locks (423 equivalent). 409 indicates stale state or concurrency conflicts and 422 invalid input. Clients retain the HTTP status on empty or non-JSON errors. Invalid successful JSON or missing required response bodies map to 502.

| Service method | HTTP | Route | Access | Request DTO | Response DTO | Errors |
|---|---|---|---|---|---|---|
| `clock.status` | GET | `/api/v3/clock/status` | Authorized staging session only | — | `ClockStatus` | 403, 404, 502 |
| `clock.set` | POST | `/api/v3/clock/set` | Authorized staging session only | `{ now: ISO; }` | `ClockStatus` | 403, 404, 409, 422, 502 |
| `clock.shift` | POST | `/api/v3/clock/shift` | Authorized staging session only | `{ deltaMs: number; }` | `ClockStatus` | 403, 404, 409, 422, 502 |
| `clock.jump` | POST | `/api/v3/clock/jump` | Authorized staging session only | `{ target: 'SHIFT_OPEN' \| 'SUN_LOCK'; }` | `ClockStatus` | 403, 404, 409, 422, 502 |
| `clock.reset` | POST | `/api/v3/clock/reset` | Authorized staging session only | — | `ClockStatus` | 403, 404, 409, 422, 502 |
| `auth.resendVerification` | POST | `/api/v3/auth/resendVerification` | Public | `{ email: string; }` | `Challenge` | 403, 409, 422 |
| `auth.verifyEmail` | POST | `/api/v3/auth/verifyEmail` | Public | `{ email: string; token: string; }` | `Account` | 403, 409, 422 |
| `auth.recover` | POST | `/api/v3/auth/recover` | Public | `{ email: string; }` | `Challenge` | 403, 409, 422 |
| `auth.resetPassword` | POST | `/api/v3/auth/resetPassword` | Public | `{ email: string; token: string; password: string; }` | `void` | 403, 409, 422 |
| `auth.login` | POST | `/api/v3/auth/login` | Public | `{ identity: string; password: string; remember?: boolean; }` | `Account` | 403 ACCOUNT_BANNED or invalid credentials |
| `auth.register` | POST | `/api/v3/auth/register` | Public | `{ name: string; email: string; password: string; }` | `Challenge` | 403, 409, 422 |
| `auth.activate` | POST | `/api/v3/auth/activate` | Public | `{ email: string; token: string; password: string; }` | `Account` | 403, 409, 422 |
| `auth.logout` | POST | `/api/v3/auth/logout` | Public | — | `void` | 403 |
| `auth.session` | GET | `/api/v3/auth/session` | Public | — | `Account \| null` | 403 |
| `auth.demo` | Local | `—` | Mock only | `{ id: string; }` | `Account` | 403 |
| `guest.booth` | GET | `/api/v3/guest/booth` | Guest browser | — | `BoothStatus` | 403 |
| `guest.join` | POST | `/api/v3/guest/join` | Guest browser | `{ code: string; }` | `GuestQueueTicket` | 409, 422, 502 |
| `guest.ticket` | GET | `/api/v3/guest/ticket` | Guest browser | — | `GuestQueueTicket \| null` | 403, 502 |
| `guest.leave` | POST | `/api/v3/guest/leave` | Guest browser | — | `void` | 409 |
| `shared.uploadEvidence` | POST | `/api/v3/uploads/evidence` | Active collector or technician | `multipart/form-data (file: Blob \| File)` | `Evidence` | 403, 409, 422, 502 |
| `shared.dashboard` | GET | `/api/v3/shared/dashboard` | Signed in | — | `Dashboard` | 403, 409, 502 |
| `shared.read` | POST | `/api/v3/shared/read` | Active account | `{ id?: string; }` | `void` | 403, 422 |
| `campus.leaveQueue` | POST | `/api/v3/campus/leaveQueue` | Active campus user | `{ id: string; }` | `void` | 400, 403, 409 |
| `campus.reschedule` | POST | `/api/v3/campus/reschedule` | Active campus user | `{ id: string; slotId: string; }` | `Booking` | 400, 403, 409 |
| `campus.updateProfile` | POST | `/api/v3/campus/updateProfile` | Active campus user | `{ name: string; }` | `void` | 400, 403, 409, 422 |
| `campus.book` | POST | `/api/v3/campus/book` | Active campus user | `{ slotId: string; items: Device[]; ownershipConfirmed: boolean; }` | `Booking` | 400, 403, 409, 422 |
| `campus.cancel` | POST | `/api/v3/campus/cancel` | Active campus user | `{ id: string; expectedLate: boolean; }` | `void` | 400, 403, 409 CUTOFF_CHANGED or unavailable |
| `campus.join` | POST | `/api/v3/campus/join` | Active campus user | `{ code: string; }` | `QueueTicket` | 400, 403, 409, 422 |
| `campus.optIn` | POST | `/api/v3/campus/optIn` | Active campus user | `{ id: string; }` | `void` | 400, 403, 409 |
| `campus.redeem` | POST | `/api/v3/campus/redeem` | Active campus user | `{ id: string; expectedVersion: number; expectedCost: number; idempotencyKey: string; }` | `DigitalVoucher` | 400, 403, 409, 422 |
| `collector.clearPendingPhoto` | POST | `/api/v3/collector/clearPendingPhoto` | Active collector | `{ formId: string; expectedVersion: number; }` | `PendingPhoto` | 400, 403, 409 PHOTO_VERSION_CONFLICT or unavailable, 422 |
| `collector.getPendingPhoto` | GET | `/api/v3/collector/getPendingPhoto` | Active collector | `{ formId: string; }` | `PendingPhoto` | 400, 403, 409 |
| `collector.uploadPendingPhoto` | POST | `/api/v3/collector/uploadPendingPhoto` | Active collector | `{ formId: string; photo: string; expectedVersion: number; }` | `PendingPhoto` | 400, 403, 409 PHOTO_VERSION_CONFLICT or unavailable, 422 |
| `collector.claim` | POST | `/api/v3/collector/claim` | Active collector | `{ id: string; }` | `void` | 400, 403, 409 |
| `collector.drop` | POST | `/api/v3/collector/drop` | Active collector | `{ id: string; reason: string; }` | `void` | 400, 403, 409, 422 |
| `collector.confirmOpening` | POST | `/api/v3/collector/confirmOpening` | Active collector | `{ id: string; }` | `void` | 400, 403, 409 |
| `collector.open` | POST | `/api/v3/collector/open` | Active collector | `{ id: string; }` | `void` | 400, 403, 409 |
| `collector.call` | POST | `/api/v3/collector/call` | Active collector | `{ id: string; }` | `void` | 400, 403, 409 |
| `collector.pause` | POST | `/api/v3/collector/pause` | Active collector | `{ id: string; }` | `void` | 400, 403, 409 |
| `collector.resume` | POST | `/api/v3/collector/resume` | Active collector | `{ id: string; }` | `void` | 400, 403, 409 |
| `collector.skip` | POST | `/api/v3/collector/skip` | Active collector | `{ id: string; }` | `void` | 400, 403, 409 |
| `collector.serve` | POST | `/api/v3/collector/serve` | Active collector | `{ id: string; }` | `void` | 400, 403, 409 |
| `collector.direct` | POST | `/api/v3/collector/direct` | Active collector | `{ visitor: string; override: boolean; }` | `void` | 400, 403, 409, 422 |
| `collector.accept` | POST | `/api/v3/collector/accept` | Active collector | `{ id: string; declaration?: string; device: Intake; expectedVersion: number; }` | `Item` | 400, 403, 409 PHOTO_VERSION_CONFLICT or unavailable, 422 |
| `collector.reject` | POST | `/api/v3/collector/reject` | Active collector | `{ id: string; declaration?: string; reason: RejectionReason; notes: string; photo: string; expectedVersion: number; }` | `void` | 400, 403, 409 PHOTO_VERSION_CONFLICT or unavailable, 422 |
| `collector.missing` | POST | `/api/v3/collector/missing` | Active collector | `{ id: string; declaration: string; expectedVersion: number; }` | `void` | 400, 403, 409 PHOTO_VERSION_CONFLICT or unavailable, 422 |
| `collector.completeVisitAndCallNext` | POST | `/api/v3/collector/completeVisitAndCallNext` | Active collector | `{ id: string; }` | `void` | 400, 403, 409 |
| `collector.finish` | POST | `/api/v3/collector/finish` | Active collector | `{ id: string; }` | `void` | 400, 403, 409 |
| `collector.edit` | POST | `/api/v3/collector/edit` | Active collector | `{ id: string; device: Intake; reason: string; expectedVersion: number; }` | `void` | 400, 403, 409 PHOTO_VERSION_CONFLICT or unavailable, 422 |
| `collector.handover` | POST | `/api/v3/collector/handover` | Active collector | `{ slotId: string; ids: string[]; placementConfirmed: boolean; expectedRevision: number; }` | `Handover` | 400, 403, 409, 422 |
| `collector.cancelHandover` | POST | `/api/v3/collector/cancelHandover` | Active collector | `{ id: string; }` | `void` | 400, 403, 409 |
| `tech.receive` | POST | `/api/v3/tech/receive` | Active technician | `{ id: string; reviewedIds: string[]; }` | `void` | 400, 403, 409 |
| `tech.weigh` | POST | `/api/v3/tech/weigh` | Active technician | `{ id: string; kg: number; }` | `void` | 400, 403, 409, 422 |
| `tech.repair` | POST | `/api/v3/tech/repair` | Active technician | `{ id: string; track: Track; }` | `void` | 400, 403, 409 |
| `tech.wipe` | POST | `/api/v3/tech/wipe` | Active technician | `{ id: string; wipe: DataWipeStatus; }` | `void` | 400, 403, 409, 422 |
| `tech.close` | POST | `/api/v3/tech/close` | Active technician | `{ id: string; recycle: boolean; wipe: DataWipeStatus; berInspectionConfirmed?: boolean; materials?: Materials; }` | `void` | 400, 403, 409, 422 |
| `tech.batch` | POST | `/api/v3/tech/batch` | Active technician | `{ ids: string[]; recyclerId: string; recyclerName: string; reviewConfirmed: boolean; handoverPhoto: string; }` | `RecyclingBatch` | 400, 403, 409, 422 |
| `staff.payout` | POST | `/api/v3/staff/payout` | Collector or technician, active or deactivated | `{ amount: number; idempotencyKey: string; }` | `Payout` | 400, 403, 409, 422 |
| `admin.updateProfile` | POST | `/api/v3/admin/updateProfile` | Active admin | `{ id: string; name: string; expectedName: string; }` | `void` | 400, 403, 409, 422 |
| `admin.listReportExports` | GET | `/api/v3/admin/listReportExports` | Active admin | — | `ReportExportRecord[]` | 403 |
| `admin.createReportExport` | POST | `/api/v3/admin/createReportExport` | Active admin | `CreateReportExportInput` | `ReportExportRecord` | 403, 422, 502 |
| `admin.invite` | POST | `/api/v3/admin/invite` | Active admin | `{ name: string; email: string; } & ({ role: 'COLLECTOR' \| 'TECHNICIAN'; } \| { role: 'ADMIN'; passkey: string; })` | `Challenge` | 400, 403 PASSKEY_INVALID / PASSKEY_LOCKED, 409, 422 |
| `admin.account` | POST | `/api/v3/admin/account` | Active admin | `{ id: string; } & ({ action: 'RESEND_INVITE' \| 'REACTIVATE'; } \| { action: 'UNSUSPEND' \| 'RESET_STAKE'; reason: string; } \| { action: 'DEACTIVATE' \| 'BAN'; reason: string; passkey: string; })` | `Challenge \| void` | 400, 403 PASSKEY_INVALID / PASSKEY_LOCKED, 409, 422 |
| `admin.schedule` | POST | `/api/v3/admin/schedule` | Active admin | `{ id: string; } & ({ action: 'RELEASE'; } \| { action: 'REJECT' \| 'CLOSE'; reason: string; } \| { action: 'ASSIGN'; collectorId: string; reason?: string; })` | `void` | 400, 403, 409, 422 |
| `admin.reassign` | POST | `/api/v3/admin/reassign` | Active admin | `{ ids: string[]; targetType: 'HANDOVER' \| 'ITEM'; techId: string; reason: string; }` | `void` | 400, 403, 409, 422 |
| `admin.confirm` | POST | `/api/v3/admin/confirm` | Active admin | `{ id: string; expectedVersion: number; reviewedIds: string[]; reviewConfirmed: boolean; }` | `void` | 400, 403, 409, 422 |
| `admin.saveReward` | POST | `/api/v3/admin/saveReward` | Active admin | `{ reward: CatalogReward; }` | `void` | 400, 403, 409, 422 |
| `admin.deleteReward` | POST | `/api/v3/admin/deleteReward` | Active admin | `{ id: string; expectedVersion: number; }` | `void` | 400, 403, 409 |
| `admin.settings` | POST | `/api/v3/admin/settings` | Active admin | `{ settings: Settings; }` | `void` | 403, 409 SETTINGS_VERSION_CONFLICT, 422 |

## Persistence and concurrency

shared.read accepts an optional JSON body. No body or {} marks all notifications for the active session recipient as read. With { id }, update only that recipient’s matching notification. Already-read, unknown and other recipients’ IDs succeed without changes. Reject malformed bodies, unexpected fields and blank or non-string IDs with 422. Never fall back to marking all on invalid input.

admin.updateProfile accepts only id, name and expectedName. Active admins may change their own name or any ACTIVE or SUSPENDED account name. Reject unexpected fields, control characters and names outside 1–100 Unicode code points after trimming (422). Reject ineligible targets (409). If the name already matches, succeed without logging. Otherwise compare expectedName exactly with the stored name (409 on conflict), update only name and record ADMIN_PROFILE_UPDATED with the session actor, target ID and old and new names atomically.

Only CAMPUS_USER self-registration requires an official APU email. Trim and lowercase emails, validate syntax and match the exact domain. Display Student for @mail.apu.edu.my and Staff for @apu.edu.my. Both retain CAMPUS_USER permissions. All three invited roles (ADMIN, COLLECTOR, TECHNICIAN) accept any valid personal or work email. Check format and uniqueness across accounts and pending registrations before counting any Admin passkey attempt. Require the passkey only for ADMIN invitations. Bind 24-hour activation to the stored invitation email, token and role.

auth.register accepts only name, email and password. Generate an internal UUID and allocate a unique ACC-YYYY-XXXXXX accountCode at verification or staff invitation using the MYT year and a six-digit sequence. Keep internal IDs for joins and mutations only. Omit deprecated campusId. Sign-in requires registered email and password only, including personal email for activated staff. For auth.login, normalize identity with trim().toLowerCase(), validate email syntax before lookup and match only account.email. Reject invalid identifiers with 403. ACC-YYYY-XXXXXX remains the canonical display code and a collector.direct lookup identifier, never a sign-in credential. Never use internal IDs or institutional IDs for public display, login or lookup.

collector.direct accepts an active verified Campus User’s accountCode or official email when the queue is empty. Only the empty string selects a guest. Resolve to the internal donor key. Supply visitorAccountCode to authorized collectors for registered tickets and collectorAccountCode and assignedTechAccountCode for authorized handovers. Collector handovers may include assignedTechName for the assigned technician. Fall back to assignedTechAccountCode when omitted. Keep these optional fields out of guest data and keep operational identities out of campus data. Do not widen account-directory access.

Validate invite name, email, role and uniqueness before passkey verification. Only ADMIN invitations require a passkey (422 if missing). They share the inviting Admin’s attempt counter and lockout with BAN and DEACTIVATE. No reason is required for invitations.

For Admin BAN and DEACTIVATE require a reason and passkey. Failures 1–4 return PASSKEY_INVALID with remainingAttempts. Failure 5 and blocked retries return PASSKEY_LOCKED with the same actor-scoped lockedUntil and zero attempts. Allow retry at or after that instant, 30 minutes from failure 5. Never deactivate the final active Admin. Deactivated Admins have an empty payout view and cannot withdraw.

Settings start at version 1. Compare settings.version atomically before replacing the document. Increment by one on success or reject stale writes with SETTINGS_VERSION_CONFLICT. Recycler name and contact (registration or contact information) must be nonblank. Keep inactive recycler IDs reserved. Reject COL-15 reasons outside rejectionReasons and require an explicit boolean recycle for tech.close.

Allocate durable IDs under the write lock using per-prefix high-water marks that survive deletion. Decimal widths are minimum padding for durable records, including DEC across years and BKG per MYT year. Never wrap or recycle IDs. Slot IDs use a fixed week offset and ordinal without modulo. Reject unsafe integer overflow. Q001–Q999 are slot-local and exhaust with 409. Visit UUIDs remain distinct from display numbers. Priority numbers B001–B005 can be reused after cancellation.

Campus responses contain only public slot fields, own records and permitted summaries. Never return staff reasons or IDs, recycler details, receipt IDs, batch proofs, or demo identities. Filter notifications by recipient and durable kind. Route only by approved role targetUrl and refId. Guest tickets omit visitor identity. Deactivated staff receive only profile, earned balance and own payout history. No settings or operational data.

Campus serverTime is required. StaffDashboard, BoothStatus and GuestQueueTicket may supply serverTime at response generation. Use these offset-bearing instants plus monotonic elapsed time for cutoff decisions. Optional strike active identifies membership in the current strike cycle. Optional batch confirmedAt records Admin confirmation, distinct from submittedAt and null while pending. On CUTOFF_CHANGED reload the dashboard and obtain fresh consent. Check booth.checkInOpen and checkInUntil on all join paths. Short codes are booth-bound and rotate at codeExpiresAt every 45 seconds. Store visitorType and entrySource independently on visits and rejections. UNKNOWN is reserved for legacy provenance.

GET /api/v3/events with credentials and topic dashboard, guest or pending-photo (plus formId) streams invalidate events. Authorize by session or guest cookie and re-read on reconnect. Never store live queue events. An edit form with no pending image returns the current savedUrl with its version. Keep a single fallback poller per scope.

Store ISO timestamps as TIMESTAMPTZ. Use Asia/Kuala_Lumpur for display, week boundaries and six-month strike expiry. Roster rows are unique by start time. Each booking owns 1–5 declarations. Each ticket belongs to one slot and optionally one booking. A declaration resolves once to an item ID, rejection ID or MISSING.

Lock affected rows before changing queue order, cancelling or receiving handovers, issuing payouts, redeeming stock. Roll back failed commands. Reject stale transitions with 409. Keep an append-only audit ledger. Never return password data or verification tokens in production. Challenge.demoToken only appears in mock mode.

Preserve initial weight after the first measurement. Sum Math.round(kg × 100) units of 10 g for each of the five explicit materials. Validate exact net balance. At first close, settle both ledgers in the item transaction with unique keys per item and ledger. Require JPEG, PNG or WebP evidence under 500000 bytes, with longest edge 1280–1600 px inclusive. Reject smaller images. POST /api/v3/uploads/evidence as multipart/form-data with one file field (compressed File or Blob). The server must decode and validate content, size and dimensions, store in R2, and return a server-issued key and URL. Use the URL in intake, edit, pending photo, rejection and batch requests. Verify object ownership on use. Mock URLs are local data URLs. Clear pending_photos on submission or after 24 hours.

Ticket.id is the unique visit ID referenced by ticketId. ticketCode and number are slot-local display codes. completeVisitAndCallNext resolves the serving visit and calls the next waiting ticket in one transaction. Publish queue_tickets changes as scoped invalidations only. watchQueue refreshes the authorized ticket/dashboard on changes or polls every 2500 ms when disconnected. Queue events do not create notifications. Login may return 403 with code ACCOUNT_BANNED.

Lock unlocked AWAITING_BATCH items during batch creation. Only a different administrator may confirm a PENDING_ADMIN batch. Stamp its receipt and transition all included items to RECYCLED atomically. Omit private recycler information, receipts and batch evidence from campus responses. Deactivated operational staff have payout access only. Suspended campus accounts have read access.

The HTTP client rejects an invalid evidence key or HTTPS object URL with 502. The mock returns a data URL instead.

Process MYT deadlines before schedule overrides. Preserve the original Collector and slot on each attendance record. Persist policy and eligibility at weekly evaluation. Combined stake top-ups and spendable shift rewards may never exceed 70 per Collector per week. Require first + 2 × extra ≤ 70. Collector and Technician opsPointsBalance must be numeric. Admin and Campus User accept null or zero. Record the initial 75-point Collector stake once as INITIAL_STAKE. Ledger dimension COLLECTOR_DEPOSIT_STAKE is unspendable. Only STAFF_OPS_POINTS funds payouts.

Suspending or banning a donor cancels confirmed bookings and ends active visits without further strikes. Recheck active status at booth opening, direct intake and dispatch. Expiry resets the active count and preserves strike history. Compare timestamps as instants. Compute registered donor credits as max(1, floor((weightHundredths × rate + 50) / 100)). Identical weight retries do not create audit edits.

Use a fresh idempotencyKey per confirmed redemption or payout intent. A matching retry by the same principal returns the original voucher or payment before checking stock or funds. Reject changed parameters with 409. Redemption requires the displayed reward version and cost. New catalog entries start at version 1. Editing, deactivating and redeeming increment the version. Submit the existing version for edits and deactivation, and version 0 for creation.

Handover.origin defaults to COLLECTOR when absent. Collector handovers retain collectorId and slotId. Only the submitting Collector may cancel before confirmation. Reject Collector cancellation of ADMIN_REASSIGN with 403.

For admin.reassign, lock the selected handovers and items, validate the entire selection and active target, then commit atomically. Reject stale membership, duplicate, pending or batch-locked item selections. HANDOVER redirects a whole awaiting handover without changing its origin, source or submittedAt. ITEM creates one AWAITING ADMIN_REASSIGN handover per previous holder, even across shifts. Set its collectorId and slotId to null. Keep original item.handoverId, stage and progress. Supply sourceAccountCode (ACC-YYYY-XXXXXX), sourceDisplayName and reassignmentReason only to Admin and the assigned Technician. Never send an account directory to technicians.

During transfer, ownerTechId is null. Project review items by awaiting handover membership, deny all bench and packing writes, and count each item once against the assigned technician for load and deactivation. Clear slaDueAt only for INSPECTING and UNDER_REPAIR. On tech.receive, lock and verify the current assignment and exact reviewed membership, assign custody and restart only unsettled clocks from confirmedAt using settings.normalHours or settings.hazardHours. AWAITING_BATCH keeps all settlement and ledger values. Preserve idempotency and reject conflicting transitions with 409.

Submit slotId, the reviewed slot.handoverRevision as expectedRevision, placement confirmation and exactly the received IDs for that shift. Receipt requires every reviewed ID. Batch submission requires the current active recycler ID and name, evidence and confirmation. Batches start at integer version 1. Compare expectedVersion with the current version atomically, reject stale confirmations with 409 and increment on success. Verify exact reviewed and linked IDs, frozen recycler, receipt, evidence, item weights and material totals before Admin confirmation. Later directory edits leave submitted snapshots intact.

## Integration notes

Use settings.eco.directReuse, settings.eco.repairedToReuse and settings.eco.recycled. Compute claimLimit(depositStakePts) from the current stake. Settings have no editable cap. beforeBookingCutoff uses the strict 23:59 MYT boundary. Pass ticket.id to queue commands and display ticket.ticketCode. Sum accepts and rejections per ticketId. The fifth stays SERVING until finish. Only empty-queue direct visits may override the limit. Priority requires completeVisitAndCallNext after every declaration resolves, including when nobody waits.

Send expectedLate from the cancellation prompt. On 409 CUTOFF_CHANGED, refresh and ask again. Only waiting tickets have a one-based position. Pass slot.id to pause/resume. Emergency backups at T-30 through before T+15 have CLAIMED plus emergencyReady and may open from T until before T+15.

Pending photos are scoped by session Collector and formId (normal ticket.id, priority declaration.id or edit item.id). Resolve the authorized form to queue_ticket_id: use the normal ticket directly, follow the pending declaration through its booking to the active ticket, or follow the editable received item to its ticket. Check Collector ownership. Bind storage metadata to that exact form, scope SSE by formId, and reject conflicting active uploads with 409. The database permits only one active row per Collector and one per ticket. Never return another form’s photo. Read version 0 initially. Stored photos start at version 1 with a nonempty storage key. After deletion the service must preserve version continuity separately for the empty API state. Send expectedVersion on upload, clear, accept, reject, missing and edit. Each successful mutation or 24-hour expiry increments version, retaining a null URL after consumption. On 409 PHOTO_VERSION_CONFLICT refetch. Poll every 2 seconds when offline from realtime. Ignore older versions.

Confirmed technician receipts only include still-owned IDs and original itemCount. Authorize operational details and logs by current ownership. Keep personal settlement ledger entries. Freeze batch snapshots and submittedAt at lock. Notify only the submitting technician of confirmation once. RESEND_INVITE returns a fresh Challenge, invalidating previous tokens.

Use mytWindow(firstDay, lastDay) and environmentalReport(items, window, batches) from frontend/src/lib/reporting.ts. Filter disposedAt from MYT midnight through the exclusive next midnight. Eco rates are positive integers. BACKEND_DEFERRED covers database locks, realtime infrastructure, R2, SMTP and scheduled jobs.

Send all five numeric material weights explicitly. Weights and payouts accept at most two decimal places. Validate unique batch and item IDs, exact snapshot membership, frozen recycler, receipt, weights, notes and all five material sums before aggregating confirmed history. Fail closed on missing snapshots. Use frozen values only and exclude pending batches. The report includes only REUSED and RECYCLED items. Repaired items are a subset of REUSED. The conversion factor is 1.39 kg CO₂ per kg.

## PDF export history

Active admins can list immutable PDF snapshots newest first. ALL_TIME requires dateStart and dateEnd both null. Derive its display range from finalized records at export and freeze it in the snapshot. MONTHLY, YEARLY and CUSTOM require inclusive YYYY-MM-DD MYT dates, with complete months or years for the respective periods. Weekly maps to CUSTOM. Reject invalid dates, reversed ranges and noncanonical periods with 422. Reject invalid confirmed snapshots with 502. Resolve the requester from the session, generate a global sequential export code matching ^RPT-[0-9]{4,}$ (RPT-0001 onwards) and store the verified report, trend and batch count atomically. COMPLETED means a snapshot was saved. Reprinting reads the saved record without creating another.

## Virtual clock

Enable only on authorized staging servers. Enforce permissions independently of the frontend flag. Return 403 for denied access or 404 if unavailable. Return an offset-bearing now, offsetMs (virtual minus server wall time), isVirtual, allowRewind=false and canReseed=false. Real time has zero offset.

Serialize changes atomically against current server time. Reject nonpositive or nonfinite shifts and past set targets with 422, and stale changes with 409. Jump strictly forward to the next shift opening or Sunday 00:00 Asia/Kuala_Lumpur. Reject reset if server wall time is behind virtual time. Never delete, reseed, rewrite or roll back existing business records, ledgers or audit history on clock changes.

Use the same advancing time for deadlines and serverTime on dashboard, booth and guest ticket responses. Publish realtime invalidations after changes.

## DTO definitions

```ts
export type QueueTicket = Ticket & { queueBoard: QueueBoard; booth?: BoothStatus }
export interface GuestQueueTicket {
  serverTime?: ISO
  id: string
  slotId: string
  ticketCode: string
  number: string
  status: Ticket['status']
  visitorType: 'NORMAL_GUEST'
  entrySource: Ticket['entrySource']
  donorUserId: null
  skips: number
  deadline: number | null
  remaining: number
  override: boolean
  cooldownUntil?: ISO
  queueBoard: QueueBoard
  booth?: BoothStatus
}
export type RealtimeScope =
  | { topic: 'dashboard' }
  | { topic: 'guest' }
  | { topic: 'pending-photo'; formId: string }
export type QueueSubscription = (
  refresh: () => void,
  disconnected: () => void,
  connected: (pollForDeadlines?: boolean) => void,
) => () => void
export interface Evidence {
  key: string
  url: string
}
export interface Challenge {
  email: string
  demoToken?: string
}
export interface ClockStatus {
  now: ISO
  isVirtual: boolean
  offsetMs: number
  allowRewind: boolean
  canReseed: boolean
}
export type ApiErrorCode =
  | 'ACCOUNT_BANNED'
  | 'CUTOFF_CHANGED'
  | 'PHOTO_VERSION_CONFLICT'
  | 'PASSKEY_INVALID'
  | 'PASSKEY_LOCKED'
  | 'SETTINGS_VERSION_CONFLICT'
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: ApiErrorCode,
    public lockedUntil?: ISO,
    public remainingAttempts?: number,
  ) {
    super(message)
  }
}
export type ISODateString = string
export type TierName = 'Bronze' | 'Silver' | 'Gold'
export type UserRole = 'ADMIN' | 'COLLECTOR' | 'TECHNICIAN' | 'CAMPUS_USER'
export type ISO = string
export type EmailPurpose =
  | 'SIGNUP_VERIFICATION'
  | 'PASSWORD_RESET'
  | 'STAFF_INVITE'
  | 'URGENT_BOOTH_CLOSURE'
export type CampusAccount = AccountDetails & {
  role: 'CAMPUS_USER'
  status: 'ACTIVE' | 'SUSPENDED' | 'BANNED'
  strikeCount: number
}
export type StaffAccount = AccountDetails & {
  role: Exclude<UserRole, 'CAMPUS_USER'>
  status: 'ACTIVE' | 'DEACTIVATED' | 'INVITED'
  strikeCount: null
}
export type Account = CampusAccount | StaffAccount
interface AccountDetails {
  id: string
  accountCode: string
  /** @deprecated Compatibility only. Use accountCode for public identification. */
  campusId?: string
  name: string
  email: string
  createdAt: ISO
  verified: boolean
  strikes: {
    active?: boolean
    id: string
    at: ISO
    reason: 'BOOKING_NO_SHOW' | 'NORMAL_QUEUE_NO_SHOW' | 'LATE_CANCELLATION'
    ref?: string
  }[]
  strikesExpireAt: ISO | null
  strikesPaused: boolean
  depositStakePts: number | null
  opsPointsBalance: number | null
  ecoPoints: number
  rewardPoints: number
}
export const categories = [
  'LAPTOP',
  'PHONE_TABLET',
  'BATTERY_POWERBANK',
  'CHARGER_CABLE',
  'AUDIO_ACCESSORY',
  'PERIPHERAL',
  'MONITOR',
  'DESKTOP',
  'EWASTE_METAL',
] as const
export type Category = (typeof categories)[number]
export const rejectionReasons = [
  'HOUSEHOLD_PLASTIC_PACKAGING',
  'CARDBOARD_PAPER_BOX',
  'GENERAL_HOUSEHOLD_TRASH',
  'NON_ELECTRONIC_GLASS_METAL',
  'LIQUID_CHEMICAL_CONTAINER',
  'OTHER_NON_EWASTE',
] as const
export type RejectionReason = (typeof rejectionReasons)[number]
export type SizeTier = 'SMALL' | 'MEDIUM' | 'LARGE'
type ItemStatus =
  | 'RECEIVED'
  | 'HANDOVER_SUBMITTED'
  | 'INSPECTING'
  | 'UNDER_REPAIR'
  | 'AWAITING_BATCH'
  | 'REUSED'
  | 'RECYCLED'
export type DataWipeStatus = 'PENDING' | 'DATA_WIPED' | 'STORAGE_REMOVED' | 'NO_STORAGE' | 'EXEMPT'
export type Track = 'SOFTWARE' | 'HARDWARE'
export type Outcome = 'DIRECT_REUSE' | 'REPAIRED_TO_REUSE' | 'DIRECT_RECYCLE' | 'BER_RECYCLE'
export const keys = ['metalsKg', 'plasticsKg', 'pcbKg', 'batteriesKg', 'otherKg'] as const
export type Materials = Record<(typeof keys)[number], number> & { otherNote: string | null }
export interface Device {
  category: Category
  sizeTier: SizeTier
  model: string
}
export interface Intake extends Device {
  isHazardous: boolean
  photo: string
}

export interface Settlement {
  slaEvaluated: boolean
  slaOutcome: 'ON_TIME' | 'OVERDUE' | null
  disposedAt: ISO | null
  settledEcoPoints: number
  settledRewardPoints: number
  settledOpsPoints: number
}
export interface Item extends Intake, Settlement {
  id: string
  donorUserId: string | null
  donorName?: string
  collectorId: string | null
  ticketId: string
  createdAt: ISO
  status: ItemStatus
  handoverId: string | null
  ownerTechId: string | null
  initialWeightKg: number | null
  actualWeightKg: number | null
  slaDueAt: ISO | null
  dataWipeStatus: DataWipeStatus
  tracks: Track[]
  batchId: string | null
  materials: Materials | null
  activeRepairTrack: Track | null
  outcome: Outcome | null
}
export type CampusItem = Omit<
  Item,
  'collectorId' | 'ownerTechId' | 'batchId' | 'materials' | 'slaOutcome' | 'settledOpsPoints'
> & {
  collectorId: null
  ownerTechId: null
  batchId: null
  materials: null
  slaOutcome: null
  settledOpsPoints: 0
}
export interface CampusSlot {
  id: string
  start: ISO
  week: ISO
  status:
    | 'UNCLAIMED'
    | 'CLAIMED'
    | 'CONFIRMED'
    | 'OPEN'
    | 'PAUSED'
    | 'TEMPORARILY_CLOSED'
    | 'COMPLETED'
  availablePlaces: number
  handoverRevision?: undefined
  collectorId?: null
  collectorName?: undefined
  dropReason?: undefined
  missed?: undefined
  emptySlotsAtLock?: undefined
  emergencyReady?: undefined
}
export interface Slot {
  handoverRevision: number
  collectorName?: string
  availablePlaces?: number
  id: string
  start: ISO
  week: ISO
  collectorId: string | null
  status: CampusSlot['status'] | 'PENDING_DROP'
  dropReason?: string
  missed?: boolean
  emptySlotsAtLock?: number
  emergencyReady?: boolean
}
export interface Booking {
  id: string
  slotId: string
  visitor: string
  number: string
  status: 'CONFIRMED' | 'CANCELLED' | 'NO_SHOW' | 'COMPLETED'
  items: (Device & {
    id: string
    status: 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'MISSING'
    itemId?: string
    rejectionId?: string
  })[]
}
export interface BoothStatus {
  serverTime?: ISO
  slotId: string | null
  status: 'OPEN' | 'PAUSED' | 'CLOSED'
  checkInOpen: boolean
  checkInUntil: ISO | null
  codeExpiresAt: ISO | null
}
export interface QueueBoard {
  nowCalling: string | null
  position: number | null
  upNext: string[]
}
export type VisitorType = 'PRIORITY' | 'NORMAL_REGISTERED' | 'NORMAL_GUEST'
export type EntrySource =
  | 'UNKNOWN'
  | 'PRE_BOOKED'
  | 'QR_WALK_IN'
  | 'DIRECT_WALK_IN'
  | 'MISSED_BOOKING_OPT_IN'
export interface Ticket {
  visitorAccountCode?: string
  ticketCode: string
  id: string
  slotId: string
  visitor: string
  number: string
  bookingId?: string
  status:
    | 'WAITING'
    | 'CALLED'
    | 'SERVING'
    | 'SKIPPED'
    | 'COMPLETED'
    | 'NO_SHOW'
    | 'EVICTED'
    | 'LEFT'
  visitorType: VisitorType
  entrySource: EntrySource
  donorUserId: string | null
  skips: number
  deadline: number | null
  remaining: number
  override: boolean
  cooldownUntil?: ISO
}
export interface Handover {
  origin?: 'COLLECTOR' | 'ADMIN_REASSIGN'
  sourceAccountCode?: string
  sourceDisplayName?: string
  reassignmentReason?: string
  collectorAccountCode?: string
  assignedTechAccountCode?: string
  assignedTechName?: string
  slotId: string | null
  id: string
  collectorId: string | null
  assignedTechId: string
  status: 'AWAITING' | 'CONFIRMED' | 'CANCELLED'
  submittedAt: ISO
  confirmedAt: ISO | null
  items: string[]
  itemCount?: number
}
export interface RecyclingBatch {
  confirmedAt?: ISO | null
  version: number
  id: string
  techId: string
  items: string[]
  submittedAt: ISO
  recyclerId: string
  recyclerSnapshot: { id: string; name: string }
  itemSnapshots: readonly Readonly<
    Omit<Item, 'materials' | 'tracks'> & {
      materials: Readonly<Materials>
      tracks: readonly Track[]
    }
  >[]
  materialsTotal: Materials
  totalWeightKg: number
  handoverPhoto: string
  status: 'PENDING_ADMIN' | 'CONFIRMED'
  receipt: { id: string; stamp: 'PENDING_ADMIN' | 'CONFIRMED'; createdAt: ISO }
}
export const rewardCategories = ['CAFETERIA_VOUCHER', 'BOOKSHOP_VOUCHER', 'WORKSHOP_PASS', 'DIGITAL_VOUCHER'] as const
export interface CatalogReward {
  version: number
  id: string
  name: string
  cost: number
  stock: number
  category: (typeof rewardCategories)[number]
  validityDays: number
  isActive: boolean
}
export interface DigitalVoucher {
  id: string
  code: string
  rewardId: string
  userId: string
  name: string
  category: CatalogReward['category']
  cost: number
  status: 'ACTIVE' | 'EXPIRED'
  redeemedAt: ISO
  expiresAt: ISO
}
export interface Audit {
  id: string
  actor: string
  action: string
  ref: string
  detail: string
  at: ISO
  delta?: number
  beneficiary?: string
}
export interface AuthorizedRecycler {
  id: string
  name: string
  contact: string
  isActive: boolean
}
export interface Settings {
  version: number
  first: number
  extra: number
  stakeLoss: number
  miss: number
  normalHours: number
  hazardHours: number
  tech: [number, number, number]
  eco: { directReuse: number; repairedToReuse: number; recycled: number }
  collectorGraceDays: number
  recyclers: AuthorizedRecycler[]
}
type OpsAccount = 'COLLECTOR_DEPOSIT_STAKE' | 'SYSTEM_OPS_POOL' | 'STAFF_OPS_POINTS' | 'PAYOUT_DISBURSED'
export interface Impact {
  count: number
  kg: number
}
export type ReportExportPeriod = 'MONTHLY' | 'YEARLY' | 'CUSTOM' | 'ALL_TIME'

export interface CreateReportExportInput {
  period: ReportExportPeriod
  dateStart: string | null
  dateEnd: string | null
}

export interface ReportExportSnapshot {
  report: EnvironmentalReport
  confirmedBatchesCount: number
  dateDisplay: string
  trendGranularityLabel: string
  trend: {
    key: string
    label: string
    range: string
    kg: number
    co2: number
    items: number
  }[]
}

export interface ReportExportRecord extends CreateReportExportInput {
  id: string
  format: 'PDF'
  periodLabel: string
  generatedAt: ISO
  requestedBy: { id: string; name: string }
  status: 'COMPLETED'
  snapshot: ReportExportSnapshot
}

export interface EnvironmentalReport {
  totalItems: number
  totalKg: number
  reusedKgPercent: number
  recycledKgPercent: number
  REUSED: Impact & { directReuse: Impact; repaired: Impact }
  RECYCLED: Impact
  categories: Record<Category, Impact>
  sizes: Record<SizeTier, Impact>
  hazardousCount: number
  materials: Record<(typeof keys)[number], number>
  co2Kg: number
}
export interface PendingPhoto {
  savedUrl?: string
  formId: string
  version: number
  url: string | null
  updatedAt: ISO | null
}
export type NotificationKind =
  | 'LEGACY'
  | 'BOOKING_CONFIRMED'
  | 'BOOKING_RESCHEDULED'
  | 'BOOKING_CANCELLED'
  | 'STRIKE_ISSUED'
  | 'ACCOUNT_SUSPENDED'
  | 'ACCOUNT_UNSUSPENDED'
  | 'URGENT_BOOTH_CLOSURE'
  | 'ITEM_RECEIVED'
  | 'ITEM_RECYCLED'
  | 'POINTS_AWARDED'
  | 'OPS_POINTS_SETTLED'
  | 'VOUCHER_ISSUED'
  | 'DROP_REQUESTED'
  | 'DROP_DECISION'
  | 'SLOT_ASSIGNED'
  | 'BOOTH_CLOSED_ALERT'
  | 'HANDOVER_AWAITING'
  | 'HANDOVER_CONFIRMED'
  | 'CUSTODY_ASSIGNED'
  | 'BATCH_PENDING_ADMIN'
  | 'BATCH_CONFIRMED'
  | 'STAKE_LOCKED'
  | 'STAKE_RESET'
  | 'STAFF_INVITE_PENDING'
  | 'SLA_RISK'
export type NotificationCategory = 'OPERATIONS' | 'SCHEDULE_COMPLIANCE' | 'ACCOUNTS_REWARDS'
export type LiveQueueEventType = 'QUEUE_CALLED' | 'QUEUE_SKIPPED' | 'QUEUE_EVICTED'
export interface AppNotification {
  id: string
  kind: NotificationKind
  category: NotificationCategory
  title: string
  targetUrl: string
  refId?: string
  userId: string
  message: string
  read: boolean
  at: ISO
}
export interface Payout {
  id: string
  userId: string
  amount: number
  status: 'PAID'
  at: ISO
}
export interface Rejection {
  id: string
  ticketId: string
  collectorId: string | null
  visitorType: VisitorType
  entrySource: EntrySource
  donorUserId: string | null
  createdAt: ISO
  reason: RejectionReason
  notes: string
  photo: string
}
export type CampusRejection = Omit<Rejection, 'collectorId'> & { collectorId: null }
export interface OpsLedgerEntry {
  id: string
  userId: string
  type:
    | 'INITIAL_STAKE'
    | 'STAKE_TOP_UP'
    | 'SHIFT_REWARD'
    | 'NO_SHOW_PENALTY'
    | 'WEEKLY_MISS_PENALTY'
    | 'STAKE_ADMIN_RESET'
    | 'TECH_DISPOSITION_REWARD'
    | 'CASH_PAYOUT'
  dimension: 'COLLECTOR_DEPOSIT_STAKE' | 'STAFF_OPS_POINTS'
  debitAccount: OpsAccount
  creditAccount: OpsAccount
  amount: number
  ref?: string
  note: string
  at: ISO
}
export interface LeaderboardEntry {
  name: string
  points: number
  monthly: number
  recycledKg: number
  mine: boolean
}
export interface StaffDashboard {
  serverTime?: ISO
  booth?: BoothStatus
  queueBoard?: undefined
  report?: EnvironmentalReport
  me: StaffAccount & { status: 'ACTIVE' }
  accounts: Account[]
  slots: Slot[]
  bookings: Booking[]
  tickets: Ticket[]
  items: Item[]
  handovers: Handover[]
  batches: RecyclingBatch[]
  rewards: CatalogReward[]
  vouchers: DigitalVoucher[]
  auditLogs: Audit[]
  settings: Settings
  notifications: AppNotification[]
  payouts: Payout[]
  rejections: Rejection[]
  opsLedger: OpsLedgerEntry[]
  leaderboard: LeaderboardEntry[]
  code: string
}
export interface CampusDashboard {
  serverTime: ISO
  booth?: BoothStatus
  queueBoard: QueueBoard
  report: EnvironmentalReport
  me: CampusAccount
  accounts: []
  slots: CampusSlot[]
  bookings: Booking[]
  tickets: Ticket[]
  items: CampusItem[]
  handovers: []
  batches: []
  rewards: CatalogReward[]
  vouchers: DigitalVoucher[]
  auditLogs: Audit[]
  settings: null
  notifications: AppNotification[]
  payouts: []
  rejections: CampusRejection[]
  opsLedger: []
  leaderboard: LeaderboardEntry[]
  code: ''
}
export interface DeactivatedStaffDashboard {
  booth?: undefined
  queueBoard?: undefined
  report?: undefined
  me: StaffAccount & { status: 'DEACTIVATED' }
  accounts: []
  slots: []
  bookings: []
  tickets: []
  items: []
  handovers: []
  batches: []
  rewards: []
  vouchers: []
  auditLogs: []
  settings: null
  notifications: []
  payouts: Payout[]
  rejections: []
  opsLedger: OpsLedgerEntry[]
  leaderboard: []
  code: ''
}
export type Dashboard = StaffDashboard | CampusDashboard | DeactivatedStaffDashboard
```
