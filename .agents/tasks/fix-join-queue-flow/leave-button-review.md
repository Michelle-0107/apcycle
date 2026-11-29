# Red Leave-queue button and shared leave-confirm dialog

Follow-up to the already-verified Join Queue fix (7a51d5e), this change lifts the leave-confirmation dialog out of `QueueScreen` into `CampusUserApp.tsx` so both Dashboard and My QR share one dialog instance, and swaps the Dashboard's top-right button to a red "Leave queue" (replacing "Join the queue") when `inQueue` is true, in the same slot. My QR's status-card trigger switches from `variant="secondary"` to `variant="danger"` and now opens the same shared dialog instead of its own local confirm state. The diff touches exactly three files — `CampusUserApp.tsx`, `DashboardPage.tsx`, `MyQrPage.tsx` — and leaves `JoinQueueModal.tsx` untouched.

Watch for: the dialog's confirm action sets `inQueue` to `false` directly inside the JSX callback in `CampusUserApp.tsx` rather than through a named handler (likely, minor style point, not a defect) — see details.

**Verdict**: APPROVED

## High-level view

The leave-confirmation dialog now lives once, in `CampusUserApp.tsx`, gated by a new `leaveConfirm` boolean and opened via a `startLeave` callback passed down to both `CampusDashboard` and `QueueScreen`. Both pages read the same `inQueue` state owned by `CampusUserApp`, so a leave confirmed from either page flips one boolean and both renders update together — there is no risk of divergence.

Dashboard's top-right action area now renders exactly one of two buttons based on `inQueue`: blue primary "Join the queue" (unchanged, wired to the pre-existing `startJoin`/`openJoinFlow`) or red danger "Leave queue" (new, wired to `startLeave`), both using the same icon, size, and container, so the header doesn't reflow between states.

My QR's in-queue status card keeps its existing layout and copy; only the button's color changed from the outlined `secondary` variant to the pre-existing `danger` variant, and its click handler now opens the shared dialog instead of a local one. The policy modal, scanner, and success-dialog flow from the prior fix are untouched.

The `danger` button variant is pre-existing (already used by the old, page-local leave dialog's confirm button before this diff), so reusing it on the two page triggers carries no new CSS risk.

<details>
<summary>Issues (0)</summary>

None.

</details>

<details><summary>Details</summary>

### Single shared leave dialog replaces two page-local ones

`git diff` confirms there is exactly one `<Modal title="Leave this queue?"` across the whole diff (added in `CampusUserApp.tsx`'s `overlays` block, gated by `leaveConfirm`), and `MyQrPage.tsx`'s old copy (state + Modal + its `useState`/`Modal` imports) is a straight deletion, not a second instance. The dialog's title, body copy, and button labels/variants are unchanged from what was removed.

The confirm action is inlined as `() => { setInQueue(false); setLeaveConfirm(false) }` directly in the JSX rather than factored into a named function alongside `startLeave`. This is a stylistic asymmetry against `openJoinFlow`/`handleJoinComplete`, which do get named handlers (confidence: likely, cosmetic only).

### Dashboard button swap occupies the same slot

```
{inQueue
  ? <Button variant="danger" icon={<Users size={17} />} onClick={startLeave}>Leave queue</Button>
  : <Button icon={<Users size={17} />} onClick={startJoin}>Join the queue</Button>}
```

Both branches sit inside the same `welcome-actions` container next to the unchanged "Show my QR" button and render via ternary, so exactly one is ever present — no state where Join and the banner can show together, and no layout jump.

### State sync and prop plumbing

`QueueScreen`'s signature dropped `setInQueue` entirely, so My QR can no longer mutate `inQueue` except through the shared dialog. `inQueue` and `leaveConfirm` both live in `CampusUserApp.tsx`, so a leave confirmed from either page updates the single source of truth both pages render from.

### Scope check

`JoinQueueModal.tsx` does not appear in the diff. The policy modal, scanner, success dialog, personal QR code, and queue banner text are all absent from the diff.

</details>

<details>
<summary>File map</summary>

- `src/roles/campus-user/CampusUserApp.tsx` — adds `leaveConfirm` state, `startLeave` callback, and the single shared "Leave this queue?" Modal; passes `startLeave` to both child pages.
- `src/roles/campus-user/pages/DashboardPage.tsx` — adds `startLeave` prop; top-right button now renders red danger "Leave queue" when `inQueue`, else the original blue "Join the queue".
- `src/roles/campus-user/pages/MyQrPage.tsx` — removes local `confirm` state and its own Modal/imports; status-card trigger switches to `variant="danger"` and calls `startLeave`.

Full diff: `git diff 7a51d5e HEAD`.

</details>

## Verification evidence (from commit message, not re-run)

The commit message for `0113551` records `npx tsc --noEmit -p tsconfig.json` → exit 0, and `npm run build` (vite build) → exit 0, "built in 718ms" (noting a transient Node OOM on the first attempt, resolved by raising heap size — an environment constraint, not a code issue). This evidence is present and sufficient; per instructions, these were not re-run. No specific articulable doubt remained after reading the diff, so no spot-check type-check was run either.
