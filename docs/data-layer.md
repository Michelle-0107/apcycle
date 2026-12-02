> **Flagged stale on 2026-12-01.** The "Not covered yet" section below says My Items, the queue, the leaderboard, and the Collector/Technician/Admin areas "still use data written into App.tsx." That's no longer accurate: `App.tsx` now only routes between role apps and holds no inline data. Per-role mock data instead lives in each role's own `data.ts` (e.g. `src/roles/admin/data.ts`), and some pages (e.g. `LeaderboardPage.tsx`) define their mock arrays inline in the component file itself. The rest of this document — the points model, the `mockApi.ts`/`localStorage`-backed redeem flow, and the file list — was checked against the current `src/data/**` and `src/services/**` and is accurate. This note flags the inaccuracy per the repo's docs-reorg task; it hasn't been rewritten to match current reality.

# APCycle prototype data layer

The Campus User area runs on shared state backed by `localStorage`, so the prototype behaves
like a real app: redeeming a reward changes points, stock, history and notifications, and the
changes survive a page refresh.

## Files

| File | What it does |
|---|---|
| `src/types/domain.ts` (re-exported via `@/types`) | Data shapes (`User`, `Reward`, `Redemption`, `PointsEntry`, `AppNotification`). Written to match what a backend API would return. |
| `src/data/seed.ts` | Starting data for the demo. |
| `src/data/tiers.ts` | Tier thresholds. `getTier()` works out the tier from `lifetimePoints`. |
| `src/services/mockApi.ts` | Fake API. Every function is `async`, reads and writes `localStorage` (key `apcycle.demo.state`), and waits about 300 ms to feel like a network call. |
| `src/state/AppContext.tsx` | `AppProvider` and `useAppState()`. Screens read data and call actions from here. |
| `src/lib/format.ts` | Date, relative-time and points formatting. |

## Two kinds of points

- `lifetimePoints` only goes up. It decides the tier and the Dashboard progress bar.
- `availablePoints` is the spending balance. Redeeming a reward lowers it.

Seed values: lifetime 1,240 (Silver), available 740. The 500-point difference is the
tumbler redeemed on 2 Nov and already claimed.

## Redeem flow (`mockApi.redeemReward`)

1. Checks the reward exists, has stock and that `availablePoints` covers the cost. Otherwise it throws an `ApiError` (`NOT_FOUND`, `OUT_OF_STOCK`, `INSUFFICIENT_POINTS`), and the dialog shows the message.
2. Subtracts the cost from `availablePoints`. `lifetimePoints` is left alone.
3. Reduces the reward's `stock` by 1.
4. Adds a redemption to the top of My Redemptions with a claim code (the redemption ID, e.g. `RDM-00482`). There is no approval step:
   - `fulfillment: 'digital'` (cafeteria voucher) starts as `Ready to Use`.
   - `fulfillment: 'pickup'` (tote, tumbler, organizer) starts as `Ready for Pickup`, with `claimLocation` saying where.
5. Adds a negative entry to the top of Points History.
6. Adds an unread notification with the code and where to use or collect it.

The student then sees the code and its QR straight away, and can reopen it from My Redemptions with **Show code**.

## Claiming (`mockApi.claimRedemption`)

Staff scan or type the code, and the status becomes `Claimed` with a `claimedAt` time. There's no
staff screen calling this yet. Suggested endpoint: `POST /redemptions/{code}/claim`.

## Resetting the demo

Profile menu (top right) > **Reset demo data** > confirm. Everything returns to `seed.ts`.
Clearing the site's storage in the browser does the same thing.

If you change the data shape, bump `SCHEMA_VERSION` in `seed.ts`. Saved data with an older
version is thrown away and reseeded, so teammates never load a broken shape.

## Moving to a real backend

Keep the function names and return types in `mockApi.ts` and replace each body with an HTTP call, for example:

| Function | Suggested endpoint |
|---|---|
| `fetchState()` | `GET /me/state` |
| `redeemReward(id)` | `POST /rewards/{id}/redeem` returns `{ data, redemption }` |
| `markNotificationRead(id)` | `PATCH /notifications/{id}` with `{ read: true }` |
| `markAllNotificationsRead()` | `POST /notifications/read-all` |

On the server, do the redeem steps in one transaction so stock and points can't drift apart.
Remove `resetDemoData()` in production. The screens and `AppContext` don't need to change.

## Not covered yet

My Items, the queue, the leaderboard and the Collector, Technician and Admin areas still use
data written into `App.tsx`. They can move into the same store later.
