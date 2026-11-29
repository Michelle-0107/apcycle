# Unify Join Queue entry points on Dashboard and My QR

Dashboard's "Join the queue" button previously only navigated to My QR; it now opens the shared policy → scanner flow directly via a new `openJoinFlow`/`startJoin` prop, matching how My QR already worked. Both pages now call the same handler and render the same single `JoinQueueFlow` modal instance from `CampusUserApp.tsx`. The Dashboard Join button is hidden whenever `inQueue` is true, so it can't appear next to the "You're #N in the queue" banner. A new `handleJoinComplete` guard no-ops if `inQueue` is already true, preventing duplicate joins at the state-setting layer rather than only at the UI layer. Watch for: the duplicate-join guard is real, but the "position" it protects is static markup (`#3`) in this codebase, so there's nothing it can concretely be seen resetting — confirmed, non-blocking.

**Verdict**: APPROVED

## High-level view

The fix is a small rewiring in `CampusUserApp.tsx`: two new named handlers, `openJoinFlow` and `handleJoinComplete`, both guarded by the existing `inQueue` boolean, replace an inline `onComplete` closure and get passed to both `CampusDashboard` and `QueueScreen` under the same `startJoin` prop name. No new state, no new components — the single `JoinQueueFlow` overlay already lived outside the page-switch logic, so pointing Dashboard's button at it was enough to make it open without a `navigate()` call.

The in-queue visibility rule on Dashboard is a one-line change: the Join button is now wrapped in `{!inQueue && ...}`, an exact complement of the pre-existing `{inQueue && <banner>}` condition, so the two can never coexist.

The duplicate-join guard sits in `handleJoinComplete` itself (`if (inQueue) return`), not just in the button's disabled/hidden state, so a stale or repeated completion call can't re-fire `setInQueue`/`setPage`/`notify`. A second guard in `openJoinFlow` blocks opening the modal at all when already in queue, which is an extra layer on top rather than the one the ticket specifically asked for.

Leaving the queue flips `inQueue` back to false through the same shared setter, so both pages' Join buttons reappear together with the same label, since the label was also unified ("Join queue" → "Join the queue" on My QR to match Dashboard's existing text).

The diff is scoped to exactly the three files this required: `CampusUserApp.tsx`, `DashboardPage.tsx`, `MyQrPage.tsx`. `JoinQueueModal.tsx`, the QR code card, and the success dialog copy are untouched.

<details>
<summary>Issues (0)</summary>

None. The only caveat raised — static `#3` position text means the "position unchanged" acceptance test can't be falsified by this codebase — is informational context, not an actionable defect in this diff.

</details>

<details>
<summary>Details</summary>

## Dashboard opens the shared flow directly, no navigation

`CampusUserApp.tsx` adds `openJoinFlow = () => { if (!inQueue) setJoinFlow(true) }` and passes it to `CampusDashboard` as a new `startJoin` prop. `DashboardPage.tsx`'s Join button `onClick` changes from `() => navigate('My QR')` to `startJoin`. `setJoinFlow(true)` only toggles the `open` prop on the single `<JoinQueueFlow>` instance rendered in `overlays`, outside the `page === ...` branches, so it renders regardless of which page is active — `page` state is never touched by this click.

## Same label, same handler, single modal instance

Both `CampusDashboard` and `QueueScreen` (My QR) now receive the identical `startJoin={openJoinFlow}` prop from `CampusUserApp.tsx`. The My QR button label changed from "Join queue" to "Join the queue" to match Dashboard's existing wording. `JoinQueueFlow` is still instantiated once in `overlays`; neither page creates its own modal.

## Join button hidden when already in queue (Dashboard)

`DashboardPage.tsx` wraps the Join button in `{!inQueue && <Button ...>Join the queue</Button>}`. The queue banner (`{inQueue && <button className="queue-banner">...View queue...}`) was already gated on `inQueue` and is untouched. The two conditions are exact complements, so the enabled Join button and the banner can never render simultaneously.

## My QR in-queue behavior preserved

`MyQrPage.tsx`'s in-queue branch — status card with position/wait text, "Leave queue" button, confirm modal — is unchanged except for the sibling not-in-queue button's label.

## Duplicate-join guard in the state-setting logic

`handleJoinComplete` in `CampusUserApp.tsx` is `() => { if (inQueue) return; setInQueue(true); setPage('My QR'); notify(...) }`, wired as `JoinQueueFlow`'s `onComplete`. If `onComplete` is invoked while `inQueue` is already `true` (a stale modal instance, a double-fire), it returns before any state mutation, so no duplicate entry is created and no position reset happens. A second guard in `openJoinFlow` itself (`if (!inQueue)`) blocks opening the modal at all on the entry side.

The "position" the ticket refers to is static markup (`#3` hardcoded in both `DashboardPage.tsx`'s banner and `MyQrPage.tsx`'s status card) — there's no numeric queue-position state to actually reset in this codebase. The guard correctly prevents `setInQueue`/`setPage`/`notify` from re-firing, but the "position unchanged" acceptance test is trivially true here because nothing could change it yet, not because the guard was exercised against a dynamic value. Confirmed by reading both files; non-blocking since the ticket's required behavior (no duplicate state mutation) is met.

## Join button reappears after Leave queue, same label on both pages

`MyQrPage.tsx`'s "Leave queue" confirm action calls `setInQueue(false)`, the setter passed through directly from `CampusUserApp.tsx`. Both `CampusDashboard` and `QueueScreen` read the same `inQueue` state: Dashboard's `{!inQueue && ...}` Join button reappears and the banner disappears; My QR's ternary flips back to the not-in-queue branch showing "Join the queue". Both buttons carry the same label text post-fix.

## Unchanged surfaces verified

`JoinQueueModal.tsx` doesn't appear in the diff at all, so policy text, scanner mechanics, and success dialog copy are untouched. The QR-code card markup in `MyQrPage.tsx` is untouched (only the sibling button's text changed), and `data.tsx` is untouched. The toast copy ("You're in! We'll let you know...") is preserved verbatim — it's a toast, not the success-dialog copy the ticket protects.

## Acceptance scenarios traced

Not in queue → Dashboard "Join the queue" → `startJoin`/`openJoinFlow` → `setJoinFlow(true)` opens the shared modal with `page` staying `'Dashboard'`; no navigation.

Not in queue → My QR "Join the queue" → identical `startJoin` prop, same modal instance.

Simulate scan → `handleJoinComplete` fires (`inQueue` was false) → `setInQueue(true)`, `setPage('My QR')`, toast fires, success dialog (unchanged) shows; Dashboard banner and My QR "Leave queue" both reflect the new state on next render.

Already in queue → Dashboard shows banner + View queue, no enabled Join button; My QR shows status card + Leave queue only.

Join attempted again while in queue → `openJoinFlow`'s guard blocks opening the modal from a stale call; `handleJoinComplete`'s guard blocks any duplicate state mutation even if `onComplete` fired — no duplicate, no reset (subject to the position caveat above).

Leave queue → `setInQueue(false)` → both pages' Join buttons reappear with the same "Join the queue" label.

## Build/typecheck evidence

Per `plan.md`'s "Verification results" section: `npx tsc --noEmit -p tsconfig.json` exited 0 with no errors, and `npm run build` (`vite build`) exited 0 (`✓ built in 58.24s`), with only pre-existing unrelated Vite config warnings.

</details>

<details>
<summary>File map</summary>

- `src/roles/campus-user/CampusUserApp.tsx` — added `openJoinFlow`/`handleJoinComplete` handlers, wired both pages to the same `startJoin` prop, pointed `JoinQueueFlow`'s `onComplete` at the guarded handler.
- `src/roles/campus-user/pages/DashboardPage.tsx` — added `startJoin` prop, Join button now `{!inQueue && ...}` gated and calls `startJoin` instead of `navigate`.
- `src/roles/campus-user/pages/MyQrPage.tsx` — label change only, "Join queue" → "Join the queue".
- `.agents/tasks/fix-join-queue-flow/plan.md` — task plan and verification log (not application code).

Full diff: `git diff HEAD~1` in the repo (commit `7a51d5e`, "fix: unify join-queue entry points with shared handler and in-queue guard").

</details>
