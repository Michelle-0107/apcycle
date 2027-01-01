import ts from 'typescript'
import { readFileSync, writeFileSync } from 'node:fs'
const read = (name) => readFileSync('src/' + name + '.ts', 'utf8')
const parse = (name) => ts.createSourceFile(name, read(name), ts.ScriptTarget.Latest, true)
const contract = parse('services/contract'),
  http = parse('services/httpApi')
const api = contract.statements.find(
  (s) => ts.isInterfaceDeclaration(s) && s.name.text === 'ApcycleApi',
)
if (!api || !ts.isInterfaceDeclaration(api)) throw Error('Missing ApcycleApi')
const methods = api.members
function properties(node) {
  if (!node || !ts.isObjectLiteralExpression(node)) throw Error('Missing HTTP route group')
  return node.properties.filter(ts.isPropertyAssignment)
}
const routes = properties(
  http.statements
    .filter(ts.isVariableStatement)
    .flatMap((s) => [...s.declarationList.declarations])
    .find((d) => d.name.getText() === 'httpApi')?.initializer,
)
const clockRoutes = properties(http.statements.filter(ts.isVariableStatement)
  .flatMap((s) => [...s.declarationList.declarations])
  .find((d) => d.name.getText() === 'clockRoutes')?.initializer)
const guards = {
  clock: 'Authorized staging session only',
  auth: 'Public',
  guest: 'Guest browser',
  shared: 'Signed in',
  staff: 'Collector or technician, active or deactivated',
  campus: 'Active campus user',
  collector: 'Active collector',
  tech: 'Active technician',
  admin: 'Active admin',
}
function errorsFor(group, method) {
  if (group === 'clock') return method === 'status' ? '403, 404, 502' : '403, 404, 409, 422, 502'
  const command = group + '.' + method
  const codes = {
    'auth.demo': '403',
    'auth.login': '403 ACCOUNT_BANNED or invalid credentials',
    'auth.session': '403',
    'auth.logout': '403',
    'guest.booth': '403',
    'guest.ticket': '403, 502',
    'guest.join': '409, 422, 502',
    'guest.leave': '409',
    'shared.read': '403, 422',
    'shared.dashboard': '403, 409, 502',
    'shared.uploadEvidence': '403, 409, 422, 502',
    'admin.listReportExports': '403',
    'admin.updateProfile': '400, 403, 409, 422',
    'admin.createReportExport': '403, 422, 502',
    'admin.invite': '400, 403 PASSKEY_INVALID / PASSKEY_LOCKED, 409, 422',
    'admin.account': '400, 403 PASSKEY_INVALID / PASSKEY_LOCKED, 409, 422',
    'admin.settings': '403, 409 SETTINGS_VERSION_CONFLICT, 422',
    'campus.cancel': '400, 403, 409 CUTOFF_CHANGED or unavailable',
  }
  if (codes[command]) return codes[command]
  if (
    group === 'collector' &&
    ['accept', 'reject', 'edit', 'missing', 'uploadPendingPhoto', 'clearPendingPhoto'].includes(
      method,
    )
  )
    return '400, 403, 409 PHOTO_VERSION_CONFLICT or unavailable, 422'
  if (group === 'auth') return '403, 409, 422'
  return (
    '400, 403, 409' +
    ([
      'claim',
      'call',
      'skip',
      'serve',
      'finish',
      'getPendingPhoto',
      'pause',
      'resume',
      'confirmOpening',
      'open',
      'completeVisitAndCallNext',
      'cancelHandover',
      'leaveQueue',
      'reschedule',
      'optIn',
      'receive',
      'repair',
      'deleteReward',
    ].includes(method)
      ? ''
      : ', 422')
  )
}
const printer = ts.createPrinter()
const code = (t) => '`' + t.replace(/\s+/g, ' ').replaceAll('|', '\\|') + '`'
const lines = [
  '# APCycle v3 REST contract',
  '',
  'Generated with `cd frontend && npm run contract` (`frontend/scripts/api-contract.mjs`) from the TypeScript contract and fetch client.',
  '',
  'For a same-origin proxy, leave `VITE_API_BASE_URL` empty and proxy `/api/v3/*`, including `/api/v3/events`. For direct cross-subdomain access, set `VITE_API_BASE_URL=https://api.apcycle.tech`. The frontend at `https://apcycle.tech` then uses `https://api.apcycle.tech/api/v3/*` for REST and `https://api.apcycle.tech/api/v3/events` for SSE.',
  '',
  "All REST requests and multipart uploads use `credentials: 'include'`. SSE uses `EventSource` with `withCredentials: true`.",
  '',
  'For cross-origin requests, allow only explicit frontend origins in CORS. For the hosted deployment, use `allow_origins=["https://apcycle.tech"]` (never `*`), `allow_credentials=True`, `allow_methods=["GET", "POST", "OPTIONS"]` and `allow_headers=["Content-Type"]`. Set session and guest cookies over HTTPS with `Secure`, `HttpOnly` and `SameSite=Lax`.',
  '',
  'Identity and role come from the session. Guest tickets use a browser cookie. For signed-out browsers, `GET /api/v3/auth/session` must return `200 OK` with JSON `null` so the frontend can show the landing page or sign-in form without reporting an error.',
  '',
  'Send JSON except for multipart uploads. GET parameters use the query string. Success returns 200 JSON or 204 for void.',
  '',
  'The mock demo switch and the `VITE_DATA_MODE=hybrid` Demo ON/OFF switch are client-side only and have no backend endpoint. In hybrid mode, Demo ON uses mock data. Demo OFF uses the same `/api/v3/*` REST and SSE contract at `VITE_API_BASE_URL` as `VITE_DATA_MODE=api`.',
  '',
  'Error JSON contains message and optionally code, lockedUntil (ISO) and remainingAttempts. This contract uses 400 for missing records (404 equivalent), 403 for sign-in and permission failures (including 401 equivalents) and coded 403 for passkey locks (423 equivalent). 409 indicates stale state or concurrency conflicts and 422 invalid input. Clients retain the HTTP status on empty or non-JSON errors. Invalid successful JSON or missing required response bodies map to 502.',
  '',
  '| Service method | HTTP | Route | Access | Request DTO | Response DTO | Errors |',
  '|---|---|---|---|---|---|---|',
]
for (const group of methods) {
  if (!ts.isPropertySignature(group) || !ts.isTypeLiteralNode(group.type))
    throw Error('Invalid API group')
  const g = group.name.getText()
  const routeGroup = g === 'clock' ? clockRoutes : properties(routes.find((x) => x.name.getText() === g)?.initializer)
  for (const fn of group.type.members) {
    if (!ts.isMethodSignature(fn) || !ts.isTypeReferenceNode(fn.type))
      throw Error('Invalid API method')
    const name = fn.name.getText()
    const handler = routeGroup.find((x) => x.name.getText() === name)?.initializer
    const demo = g === 'auth' && name === 'demo'
    if (!handler || !ts.isArrowFunction(handler) || !ts.isCallExpression(handler.body))
      throw Error('Missing route: ' + g + '.' + name)
    const body = handler.body
    if (
      !demo &&
      (body.expression.getText() !== (g === 'clock' ? 'clockRequest' : 'request') ||
        !ts.isStringLiteral(body.arguments[0]) ||
        body.arguments[0].text !==
          (name === 'uploadEvidence' ? 'uploads/evidence' : g + '/' + name))
    )
      throw Error('Invalid route: ' + g + '.' + name)
    const route = demo
      ? '—'
      : name === 'uploadEvidence'
        ? '/api/v3/uploads/evidence'
        : '/api/v3/' + g + '/' + name
    const verb = demo ? 'Local' : (body.arguments[2]?.getText().replace(/['"]/g, '') ?? 'POST')
    const guard = demo
      ? 'Mock only'
      : name === 'uploadEvidence'
        ? 'Active collector or technician'
        : name === 'read'
          ? 'Active account'
          : guards[g]
    lines.push(
      '| ' +
        [
          code(g + '.' + name),
          verb,
          code(route),
          guard,
          name === 'uploadEvidence'
            ? code('multipart/form-data (file: Blob | File)')
            : fn.parameters.length
              ? code(printer.printNode(ts.EmitHint.Unspecified, fn.parameters[0].type, contract))
              : '—',
          code(fn.type.typeArguments[0].getText()),
          errorsFor(g, name),
        ].join(' | ') +
        ' |',
    )
  }
}
lines.push(
  '',
  '## Persistence and concurrency',
  '',
  'shared.read accepts an optional JSON body. No body or {} marks all notifications for the active session recipient as read. With { id }, update only that recipient’s matching notification. Already-read, unknown and other recipients’ IDs succeed without changes. Reject malformed bodies, unexpected fields and blank or non-string IDs with 422. Never fall back to marking all on invalid input.',
  '',
  'admin.updateProfile accepts only id, name and expectedName. Active admins may change their own name or any ACTIVE or SUSPENDED account name. Reject unexpected fields, control characters and names outside 1–100 Unicode code points after trimming (422). Reject ineligible targets (409). If the name already matches, succeed without logging. Otherwise compare expectedName exactly with the stored name (409 on conflict), update only name and record ADMIN_PROFILE_UPDATED with the session actor, target ID and old and new names atomically.',
  '',
  'Only CAMPUS_USER self-registration requires an official APU email. Trim and lowercase emails, validate syntax and match the exact domain. Display Student for @mail.apu.edu.my and Staff for @apu.edu.my. Both retain CAMPUS_USER permissions. All three invited roles (ADMIN, COLLECTOR, TECHNICIAN) accept any valid personal or work email. Check format and uniqueness across accounts and pending registrations before counting any Admin passkey attempt. Require the passkey only for ADMIN invitations. Bind 24-hour activation to the stored invitation email, token and role.',
  '',
  'auth.register accepts only name, email and password. Generate an internal UUID and allocate a unique ACC-YYYY-XXXXXX accountCode at verification or staff invitation using the MYT year and a six-digit sequence. Keep internal IDs for joins and mutations only. Omit deprecated campusId. Sign-in requires registered email and password only, including personal email for activated staff. For auth.login, normalize identity with trim().toLowerCase(), validate email syntax before lookup and match only account.email. Reject invalid identifiers with 403. ACC-YYYY-XXXXXX remains the canonical display code and a collector.direct lookup identifier, never a sign-in credential. Never use internal IDs or institutional IDs for public display, login or lookup.',
  '',
  'collector.direct accepts an active verified Campus User’s accountCode or official email when the queue is empty. Only the empty string selects a guest. Resolve to the internal donor key. Supply visitorAccountCode to authorized collectors for registered tickets and collectorAccountCode and assignedTechAccountCode for authorized handovers. Collector handovers may include assignedTechName for the assigned technician. Fall back to assignedTechAccountCode when omitted. Keep these optional fields out of guest data and keep operational identities out of campus data. Do not widen account-directory access.',
  '',
  'Validate invite name, email, role and uniqueness before passkey verification. Only ADMIN invitations require a passkey (422 if missing). They share the inviting Admin’s attempt counter and lockout with BAN and DEACTIVATE. No reason is required for invitations.',
  '',
  'For Admin BAN and DEACTIVATE require a reason and passkey. Failures 1–4 return PASSKEY_INVALID with remainingAttempts. Failure 5 and blocked retries return PASSKEY_LOCKED with the same actor-scoped lockedUntil and zero attempts. Allow retry at or after that instant, 30 minutes from failure 5. Never deactivate the final active Admin. Deactivated Admins have an empty payout view and cannot withdraw.',
  '',
  'Settings start at version 1. Compare settings.version atomically before replacing the document. Increment by one on success or reject stale writes with SETTINGS_VERSION_CONFLICT. Recycler name and contact (registration or contact information) must be nonblank. Keep inactive recycler IDs reserved. Reject COL-15 reasons outside rejectionReasons and require an explicit boolean recycle for tech.close.',
  '',
  'Allocate durable IDs under the write lock using per-prefix high-water marks that survive deletion. Decimal widths are minimum padding for durable records, including DEC across years and BKG per MYT year. Never wrap or recycle IDs. Slot IDs use a fixed week offset and ordinal without modulo. Reject unsafe integer overflow. Q001–Q999 are slot-local and exhaust with 409. Visit UUIDs remain distinct from display numbers. Priority numbers B001–B005 can be reused after cancellation.',
  '',
  'Campus responses contain only public slot fields, own records and permitted summaries. Never return staff reasons or IDs, recycler details, receipt IDs, batch proofs, or demo identities. Filter notifications by recipient and durable kind. Route only by approved role targetUrl and refId. Guest tickets omit visitor identity. Deactivated staff receive only profile, earned balance and own payout history. No settings or operational data.',
  '',
  'Campus serverTime is required. StaffDashboard, BoothStatus and GuestQueueTicket may supply serverTime at response generation. Use these offset-bearing instants plus monotonic elapsed time for cutoff decisions. Optional strike active identifies membership in the current strike cycle. Optional batch confirmedAt records Admin confirmation, distinct from submittedAt and null while pending. On CUTOFF_CHANGED reload the dashboard and obtain fresh consent. Check booth.checkInOpen and checkInUntil on all join paths. Short codes are booth-bound and rotate at codeExpiresAt every 45 seconds. Store visitorType and entrySource independently on visits and rejections. UNKNOWN is reserved for legacy provenance.',
  '',
  'GET /api/v3/events with credentials and topic dashboard, guest or pending-photo (plus formId) streams invalidate events. Authorize by session or guest cookie and re-read on reconnect. Never store live queue events. An edit form with no pending image returns the current savedUrl with its version. Keep a single fallback poller per scope.',
  '',
  'Store ISO timestamps as TIMESTAMPTZ. Use Asia/Kuala_Lumpur for display, week boundaries and six-month strike expiry. Roster rows are unique by start time. Each booking owns 1–5 declarations. Each ticket belongs to one slot and optionally one booking. A declaration resolves once to an item ID, rejection ID or MISSING.',
  '',
  'Lock affected rows before changing queue order, cancelling or receiving handovers, issuing payouts, redeeming stock. Roll back failed commands. Reject stale transitions with 409. Keep an append-only audit ledger. Never return password data or verification tokens in production. Challenge.demoToken only appears in mock mode.',
  '',
  'Preserve initial weight after the first measurement. Sum Math.round(kg × 100) units of 10 g for each of the five explicit materials. Validate exact net balance. At first close, settle both ledgers in the item transaction with unique keys per item and ledger. Require JPEG, PNG or WebP evidence under 500000 bytes, with longest edge 1280–1600 px inclusive. Reject smaller images. POST /api/v3/uploads/evidence as multipart/form-data with one file field (compressed File or Blob). The server must decode and validate content, size and dimensions, store in R2, and return a server-issued key and URL. Use the URL in intake, edit, pending photo, rejection and batch requests. Verify object ownership on use. Mock URLs are local data URLs. Clear pending_photos on submission or after 24 hours.',
  '',
  'Ticket.id is the unique visit ID referenced by ticketId. ticketCode and number are slot-local display codes. completeVisitAndCallNext resolves the serving visit and calls the next waiting ticket in one transaction. Publish queue_tickets changes as scoped invalidations only. watchQueue refreshes the authorized ticket/dashboard on changes or polls every 2500 ms when disconnected. Queue events do not create notifications. Login may return 403 with code ACCOUNT_BANNED.',
  '',
  'Lock unlocked AWAITING_BATCH items during batch creation. Only a different administrator may confirm a PENDING_ADMIN batch. Stamp its receipt and transition all included items to RECYCLED atomically. Omit private recycler information, receipts and batch evidence from campus responses. Deactivated operational staff have payout access only. Suspended campus accounts have read access.',
  '',
  'The HTTP client rejects an invalid evidence key or HTTPS object URL with 502. The mock returns a data URL instead.',
  '',
  'Process MYT deadlines before schedule overrides. Preserve the original Collector and slot on each attendance record. Persist policy and eligibility at weekly evaluation. Combined stake top-ups and spendable shift rewards may never exceed 70 per Collector per week. Require first + 2 × extra ≤ 70. Collector and Technician opsPointsBalance must be numeric. Admin and Campus User accept null or zero. Record the initial 75-point Collector stake once as INITIAL_STAKE. Ledger dimension COLLECTOR_DEPOSIT_STAKE is unspendable. Only STAFF_OPS_POINTS funds payouts.',
  '',
  'Suspending or banning a donor cancels confirmed bookings and ends active visits without further strikes. Recheck active status at booth opening, direct intake and dispatch. Expiry resets the active count and preserves strike history. Compare timestamps as instants. Compute registered donor credits as max(1, floor((weightHundredths × rate + 50) / 100)). Identical weight retries do not create audit edits.',
  '',
  'Use a fresh idempotencyKey per confirmed redemption or payout intent. A matching retry by the same principal returns the original voucher or payment before checking stock or funds. Reject changed parameters with 409. Redemption requires the displayed reward version and cost. New catalog entries start at version 1. Editing, deactivating and redeeming increment the version. Submit the existing version for edits and deactivation, and version 0 for creation.',
  '',
  "Handover.origin defaults to COLLECTOR when absent. Collector handovers retain collectorId and slotId. Only the submitting Collector may cancel before confirmation. Reject Collector cancellation of ADMIN_REASSIGN with 403.",
  '',
  "For admin.reassign, lock the selected handovers and items, validate the entire selection and active target, then commit atomically. Reject stale membership, duplicate, pending or batch-locked item selections. HANDOVER redirects a whole awaiting handover without changing its origin, source or submittedAt. ITEM creates one AWAITING ADMIN_REASSIGN handover per previous holder, even across shifts. Set its collectorId and slotId to null. Keep original item.handoverId, stage and progress. Supply sourceAccountCode (ACC-YYYY-XXXXXX), sourceDisplayName and reassignmentReason only to Admin and the assigned Technician. Never send an account directory to technicians.",
  '',
  "During transfer, ownerTechId is null. Project review items by awaiting handover membership, deny all bench and packing writes, and count each item once against the assigned technician for load and deactivation. Clear slaDueAt only for INSPECTING and UNDER_REPAIR. On tech.receive, lock and verify the current assignment and exact reviewed membership, assign custody and restart only unsettled clocks from confirmedAt using settings.normalHours or settings.hazardHours. AWAITING_BATCH keeps all settlement and ledger values. Preserve idempotency and reject conflicting transitions with 409.",
  '',
  'Submit slotId, the reviewed slot.handoverRevision as expectedRevision, placement confirmation and exactly the received IDs for that shift. Receipt requires every reviewed ID. Batch submission requires the current active recycler ID and name, evidence and confirmation. Batches start at integer version 1. Compare expectedVersion with the current version atomically, reject stale confirmations with 409 and increment on success. Verify exact reviewed and linked IDs, frozen recycler, receipt, evidence, item weights and material totals before Admin confirmation. Later directory edits leave submitted snapshots intact.',
  '',
  '## Integration notes',
  '',
  'Use settings.eco.directReuse, settings.eco.repairedToReuse and settings.eco.recycled. Compute claimLimit(depositStakePts) from the current stake. Settings have no editable cap. beforeBookingCutoff uses the strict 23:59 MYT boundary. Pass ticket.id to queue commands and display ticket.ticketCode. Sum accepts and rejections per ticketId. The fifth stays SERVING until finish. Only empty-queue direct visits may override the limit. Priority requires completeVisitAndCallNext after every declaration resolves, including when nobody waits.',
  '',
  'Send expectedLate from the cancellation prompt. On 409 CUTOFF_CHANGED, refresh and ask again. Only waiting tickets have a one-based position. Pass slot.id to pause/resume. Emergency backups at T-30 through before T+15 have CLAIMED plus emergencyReady and may open from T until before T+15.',
  '',
  'Pending photos are scoped by session Collector and formId (normal ticket.id, priority declaration.id or edit item.id). Resolve the authorized form to queue_ticket_id: use the normal ticket directly, follow the pending declaration through its booking to the active ticket, or follow the editable received item to its ticket. Check Collector ownership. Bind storage metadata to that exact form, scope SSE by formId, and reject conflicting active uploads with 409. The database permits only one active row per Collector and one per ticket. Never return another form’s photo. Read version 0 initially. Stored photos start at version 1 with a nonempty storage key. After deletion the service must preserve version continuity separately for the empty API state. Send expectedVersion on upload, clear, accept, reject, missing and edit. Each successful mutation or 24-hour expiry increments version, retaining a null URL after consumption. On 409 PHOTO_VERSION_CONFLICT refetch. Poll every 2 seconds when offline from realtime. Ignore older versions.',
  '',
  'Confirmed technician receipts only include still-owned IDs and original itemCount. Authorize operational details and logs by current ownership. Keep personal settlement ledger entries. Freeze batch snapshots and submittedAt at lock. Notify only the submitting technician of confirmation once. RESEND_INVITE returns a fresh Challenge, invalidating previous tokens.',
  '',
  'Use mytWindow(firstDay, lastDay) and environmentalReport(items, window, batches) from frontend/src/lib/reporting.ts. Filter disposedAt from MYT midnight through the exclusive next midnight. Eco rates are positive integers. BACKEND_DEFERRED covers database locks, realtime infrastructure, R2, SMTP and scheduled jobs.',
  '',
  'Send all five numeric material weights explicitly. Weights and payouts accept at most two decimal places. Validate unique batch and item IDs, exact snapshot membership, frozen recycler, receipt, weights, notes and all five material sums before aggregating confirmed history. Fail closed on missing snapshots. Use frozen values only and exclude pending batches. The report includes only REUSED and RECYCLED items. Repaired items are a subset of REUSED. The conversion factor is 1.39 kg CO₂ per kg.',
  '',
  '## PDF export history',
  '',
  'Active admins can list immutable PDF snapshots newest first. ALL_TIME requires dateStart and dateEnd both null. Derive its display range from finalized records at export and freeze it in the snapshot. MONTHLY, YEARLY and CUSTOM require inclusive YYYY-MM-DD MYT dates, with complete months or years for the respective periods. Weekly maps to CUSTOM. Reject invalid dates, reversed ranges and noncanonical periods with 422. Reject invalid confirmed snapshots with 502. Resolve the requester from the session, generate a global sequential export code matching ^RPT-[0-9]{4,}$ (RPT-0001 onwards) and store the verified report, trend and batch count atomically. COMPLETED means a snapshot was saved. Reprinting reads the saved record without creating another.',
  '',
  '## Virtual clock',
  '',
  'Enable only on authorized staging servers. Enforce permissions independently of the frontend flag. Return 403 for denied access or 404 if unavailable. Return an offset-bearing now, offsetMs (virtual minus server wall time), isVirtual, allowRewind=false and canReseed=false. Real time has zero offset.',
  '',
  'Serialize changes atomically against current server time. Reject nonpositive or nonfinite shifts and past set targets with 422, and stale changes with 409. Jump strictly forward to the next shift opening or Sunday 00:00 Asia/Kuala_Lumpur. Reject reset if server wall time is behind virtual time. Never delete, reseed, rewrite or roll back existing business records, ledgers or audit history on clock changes.',
  '',
  'Use the same advancing time for deadlines and serverTime on dashboard, booth and guest ticket responses. Publish realtime invalidations after changes.',
  '',
  '## DTO definitions',
  '',
  '```ts',
  ...contract.statements
    .filter((s) => !ts.isImportDeclaration(s) && s !== api)
    .map((s) => s.getText()),
  read('types/domain').trim(),
  '```',
  '',
)
writeFileSync('../docs/api-contract.md', lines.join('\n'))
