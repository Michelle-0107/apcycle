# Implementation Plan — Fix Join Queue Flow

## Design decisions (made during exploration, no separate design doc needed)

- **Single source of truth for `inQueue` already exists** in `CampusUserApp.tsx` (`useState`) and is prop-drilled to both `CampusDashboard` and `QueueScreen`. No new state container is needed; both pages already re-render off the same boolean.
- **The duplicate-join guard is a short-circuit in the completion handler**, not a new backend call. Per `DATA_LAYER.md`, queue state is plain `useState` in `CampusUserApp.tsx`, so "server-side" guard = guard inside the function that mutates `inQueue`, independent of whether the UI button was clickable.
- **One shared `openJoinFlow` handler** replaces the two separate click handlers (Dashboard's `navigate('My QR')` and My QR's inline `() => setJoinFlow(true)`). Both pages receive it via the existing `startJoin` prop name (My QR already uses `startJoin`; Dashboard will adopt the same prop name for consistency).
- **Button label unification**: Dashboard currently says "Join the queue", My QR says "Join queue". Keep "Join the queue" (already Dashboard's and the acceptance-test's wording) and update My QR's button copy to match. This is a label-only change, not a policy/copy change barred by the ticket (policy text and success-dialog copy inside `JoinQueueModal.tsx` are untouched).
- **Guard placed in both the opener and the completer** for defense in depth: `openJoinFlow` no-ops if already in queue (covers stale/disabled-button edge cases and any future programmatic call), and `handleJoinComplete` no-ops if already in queue (covers the literal race described in the ticket — modal completing while state says already-joined). Both checks read the same `inQueue` state, so there's one behavioral rule, just enforced at two call sites.

## Steps

- [ ] 1. Rewire `CampusUserApp.tsx`: replace the inline `onComplete` arrow function with two named handlers, `openJoinFlow` and `handleJoinComplete`, both guarded by `inQueue`; pass `openJoinFlow` to both `CampusDashboard` and `QueueScreen` as the `startJoin` prop.
      - Add `const openJoinFlow = () => { if (!inQueue) setJoinFlow(true) }` above the `return`.
      - Add `const handleJoinComplete = () => { if (inQueue) return; setInQueue(true); setPage('My QR'); notify('You’re in! We’ll let you know when it’s your turn at Booth A') }` (keep the existing notify copy verbatim — it's not policy/success-dialog text, just a toast, and the ticket doesn't ask to change it).
      - Change `<JoinQueueFlow open={joinFlow} onClose={() => setJoinFlow(false)} onComplete={() => {...}} />` to use `onComplete={handleJoinComplete}`.
      - Change `<CampusDashboard navigate={navigate} inQueue={inQueue} openItem={...} />` to also pass `startJoin={openJoinFlow}`.
      - Change `<QueueScreen inQueue={inQueue} setInQueue={setInQueue} startJoin={() => setJoinFlow(true)} />` to `startJoin={openJoinFlow}`.
      - Files: `src/roles/campus-user/CampusUserApp.tsx`
      - Verify: `npx tsc --noEmit -p tsconfig.json` from repo root — no new type errors (will currently fail until step 2 updates `CampusDashboard`'s prop type too; re-run after step 2).

- [ ] 2. Update `DashboardPage.tsx`: accept a `startJoin: () => void` prop, make the "Join the queue" button render only when `!inQueue`, and wire its `onClick` to `startJoin` instead of `navigate('My QR')`.
      - Change the component signature from `{ navigate, inQueue, openItem }` to `{ navigate, inQueue, startJoin, openItem }` (add `startJoin: () => void` to the inline prop type).
      - In the `welcome-actions` div, wrap the existing `<Button icon={<Users size={17} />} onClick={() => navigate('My QR')}>Join the queue</Button>` in `{!inQueue && (...)}` and change its `onClick` to `startJoin`. Leave the "Show my QR" button and the queue banner (with "View queue") untouched — the banner already only renders `{inQueue && ...}`.
      - Files: `src/roles/campus-user/pages/DashboardPage.tsx`
      - Verify: `npx tsc --noEmit -p tsconfig.json` — passes with no errors referencing `DashboardPage.tsx` or `CampusUserApp.tsx`.

- [ ] 3. Update `MyQrPage.tsx`: change the not-in-queue button label from "Join queue" to "Join the queue" to match the Dashboard's wording (the `onClick={startJoin}` wiring is already correct and unchanged).
      - In the not-in-queue branch, change `<Button size="sm" icon={<ScanLine size={16} />} onClick={startJoin}>Join queue</Button>` text to `Join the queue`.
      - Do not touch the in-queue branch (`Leave queue` button, status card), the QR card, or the leave-confirmation modal — these already satisfy the ticket's requirement 4 and 6 as-is, since they read/write the same `inQueue` prop from `CampusUserApp`.
      - Files: `src/roles/campus-user/pages/MyQrPage.tsx`
      - Verify: `npx tsc --noEmit -p tsconfig.json` — no errors. Then `pnpm run build` from repo root — build succeeds (confirms Vite/esbuild can bundle the changed files; this project's `build` script is `vite build`, there is no separate `lint`/`test` script in `package.json`).

- [ ] 4. Manual/code trace of all six acceptance scenarios against the final code paths (no code change in this step — a verification pass only; do this by re-reading the three edited files plus `JoinQueueModal.tsx`, not by starting a new dev server, since one is already running per `AGENTS.md`).
      - Trace and confirm each holds:
        1. Not in queue → Dashboard "Join the queue" click → `startJoin` = `openJoinFlow` → `inQueue` is false so `setJoinFlow(true)` → `JoinQueueFlow` overlay (rendered unconditionally in `overlays`, independent of `page`) opens step 1 "Before you join" while `page` stays `'Dashboard'` — no navigation occurred. Tick checkbox → "Continue to scanner" → step 2 scanner dialog. ✓
        2. Not in queue → My QR "Join the queue" click → same `startJoin` prop, same modal instance, same flow. ✓
        3. "Simulate scan" in step 2 → `JoinQueueModal` sets `step=3` and calls `onComplete` = `handleJoinComplete` → `inQueue` was false so it proceeds: `setInQueue(true)`, `setPage('My QR')`, `notify(...)`. Step 3 success dialog ("You’re in the queue") renders unchanged. Closing it (`close()` → `onClose` → `setJoinFlow(false)`) leaves `page='My QR'` showing the Leave-queue status card; navigating to Dashboard shows the banner. ✓
        4. Already in queue (`inQueue=true`) → Dashboard: the `{!inQueue && <Button>...}` wrapper added in step 2 hides the button, leaving only the banner + "View queue". My QR: existing ternary already shows only the status card + "Leave queue", no Join button. ✓
        5. Join attempted again while in queue → `openJoinFlow` no-ops (`if (!inQueue)` guard fails) so the modal never opens from a stale/direct call; and even if `onComplete` were invoked while `inQueue` is already true (e.g. a leftover modal instance), `handleJoinComplete`'s `if (inQueue) return` skips `setInQueue`/`setPage`/`notify`, so no duplicate entry and no position reset (position text is static `#3` in both pages' markup, so it cannot change anyway). ✓
        6. "Leave queue" in `MyQrPage.tsx`'s confirm modal calls `setInQueue(false)` (the setter passed straight through from `CampusUserApp`) → both `CampusDashboard` (button reappears via `!inQueue`, banner disappears) and `QueueScreen` (Join button reappears) re-render off the same state. ✓
      - Files: none (verification only)
      - Verify: all six bullets above confirmed true by inspection of the post-edit source; also re-run `npx tsc --noEmit -p tsconfig.json` and `pnpm run build` one final time from repo root to confirm the whole change set is type-clean and builds.

## Verification results (iteration 1)

- `npx tsc --noEmit -p tsconfig.json` — exit code 0, no errors.
- `npm run build` (`vite build`) — exit code 0, `✓ built in 58.24s`. Only pre-existing, unrelated Vite config warnings (`__dirname`, JSON import attributes) were printed; no errors.
- Edits made exactly as planned in `CampusUserApp.tsx` (added `openJoinFlow`/`handleJoinComplete`, wired both `CampusDashboard` and `QueueScreen` to the same `startJoin={openJoinFlow}` prop, `JoinQueueFlow`'s `onComplete` now points at `handleJoinComplete`), `DashboardPage.tsx` (added `startJoin` prop, wrapped the Join button in `{!inQueue && ...}`, `onClick={startJoin}`), and `MyQrPage.tsx` (label changed from "Join queue" to "Join the queue"; `startJoin` wiring was already correct).
- Acceptance-scenario trace (static, by inspection, dev server not restarted):
  1. Not in queue → Dashboard "Join the queue" click calls `startJoin` = `openJoinFlow`; `inQueue` is false so `setJoinFlow(true)` opens the shared `JoinQueueFlow` overlay while `page` stays `'Dashboard'` — no `navigate` call occurs. Tick checkbox enables "Continue to scanner" → step 2 scanner dialog opens. ✓
  2. Not in queue → My QR "Join the queue" click uses the identical `startJoin={openJoinFlow}` prop → same modal instance, same flow. ✓
  3. "Simulate scan" sets `step=3` and calls `onComplete` = `handleJoinComplete`; since `inQueue` was false, it runs `setInQueue(true)`, `setPage('My QR')`, `notify(...)`. Step 3 success dialog text is unchanged. After closing, My QR shows the Leave-queue status card; Dashboard shows the "You're #3 in the queue" banner. ✓
  4. Already in queue (`inQueue=true`): Dashboard's `{!inQueue && <Button>...}` hides the Join button, leaving only the banner + "View queue"; My QR's existing ternary shows only the status card + "Leave queue". ✓
  5. Join attempted again while in queue: `openJoinFlow`'s `if (!inQueue)` guard prevents the modal from opening via a stale/direct call; `handleJoinComplete`'s `if (inQueue) return` guard skips `setInQueue`/`setPage`/`notify` even if invoked, so no duplicate join and no position reset. ✓
  6. "Leave queue" in `MyQrPage.tsx`'s confirm modal calls `setInQueue(false)` (the same setter from `CampusUserApp`), so both `CampusDashboard` (Join button reappears, banner disappears) and `QueueScreen` (Join button reappears) re-render off the same `inQueue` state, both using the "Join the queue" label. ✓
- No changes made to `JoinQueueModal.tsx` policy text, scanner mechanics, success-dialog copy, the My QR QR-code card, or `data.tsx`.

## Explicitly out of scope (per ticket)

- `JoinQueueModal.tsx` policy text, scanner UI mechanics, and success-dialog copy — untouched in all steps above.
- The My QR QR-code card and `data.tsx` — untouched; `data.tsx` only holds unrelated `campusItems` mock data and needs no edits for this fix.
- No new backend/data-layer endpoint — the guard is the `inQueue` check inside `handleJoinComplete`/`openJoinFlow` in `CampusUserApp.tsx`, consistent with `DATA_LAYER.md`'s note that queue state is still local `useState`, not migrated to `mockApi`.
