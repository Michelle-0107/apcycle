# APCycle v3 Data Layer

This document describes the frontend data layer shared across Campus User, Collector, Technician, Admin, and Anonymous Guest flows. For the exact REST endpoint specification and DTO definitions, see [api-contract.md](./api-contract.md).

## Core Files

| File | Responsibility |
|---|---|
| `src/types/domain.ts` | Canonical v3 domain models (`Account`, `Item`, `Slot`, `Booking`, `Ticket`, `QueueBoard`, `Handover`, `RecyclingBatch`, `CatalogReward`, `DigitalVoucher`, `Settings`, `EnvironmentalReport`, etc.). |
| `src/services/contract.ts` | `ApcycleApi` TypeScript contract, `ApiError` (including `code?: 'ACCOUNT_BANNED'`), `QueueTicket`, `QueueSubscription`, `Evidence`, `Challenge`. |
| `src/services/index.ts` | Exports `api` (switches between `mockApi` and `httpApi` via `VITE_DATA_MODE`), `mockMode`, and `watchQueue`. |
| `src/services/mockApi.ts` | Browser-persisted mock backend implementing all v3 invariants (MYT cutoffs, row-like guards, 2-decimal precision, immutable batch snapshots). |
| `src/services/httpApi.ts` | Fetch client targeting `/api/v3/*` with cookie credentials, plus `watchQueue()` realtime invalidation with 2.5s polling fallback. |
| `src/state/AppContext.tsx` | `Workspace` context subscribing via `watchQueue`, exposing `data`, `run()`, `ask()`, `pending`, `unread`, `signOut`, and `switchUser`. |
| `src/lib/format.ts` | Shared helpers: `beforeBookingCutoff`, `claimLimit`, `precise`, `units`, `settlement`, `myt`, `kg`, `rm`. |
| `src/lib/reporting.ts` | Environmental reporting helpers: `mytWindow`, `environmentalReport`. |
| `src/data/tiers.ts` | Lifetime Eco-Points Recycler tier thresholds (`Bronze` 500, `Silver` 1,000, `Gold` 3,000). |

## Points & Balances Model

- **Campus User:**
  - `ecoPoints`: Lifetime score credited once on Technician disposition (`Math.max(1, Math.round(weightKg * rate))`, where `settings.eco` defines `directReuse`, `repairedToReuse`, and `recycled` in `pts/kg`). Never deducted.
  - `rewardPoints`: Credited 1:1 alongside `ecoPoints`. Deducted only when redeeming digital vouchers.
  - Anonymous guests (`donorUserId === null`) always earn `0` points.
- **Collector:**
  - `depositStakePts`: Virtual stake starting at `75 pts` (un-redeemable). Controls weekly slot claim cap via `claimLimit(stake) = min(3, floor(stake / 25))`.
  - `opsPointsBalance`: Redeemable balance (`1 pt = RM 1.00`, up to 2 decimals) refilled only after stake reaches `75`.
- **Technician:**
  - `opsPointsBalance`: Earned on first final disposition only if completed within SLA (`+10` Repaired / `+5` Direct Reuse / `+3` Recycle, configurable in `settings.tech`).

## Digital Vouchers (No Physical Merch Pickup)

- Rewards catalog (`CatalogReward`) contains **digital vouchers & passes only** (`Cafeteria Voucher`, `Bookshop Voucher`, `Workshop Pass`, `Digital Voucher`).
- `api.campus.redeem({ id })` deducts `rewardPoints`, decrements stock, and immediately issues a `DigitalVoucher` (`ACTIVE`, with `expiresAt`).
- Expired vouchers (`EXPIRED`) disable QR display in the UI. Vouchers are presented directly to participating campus outlets; there is no Admin pickup QR scanning workflow.

## Queue Sync, Photo Sync & Evidence

- Live queue updates (`CALLED`, `SKIPPED`, `EVICTED`) are **never** stored in `notifications`. `Workspace` and `GuestQueueTicket` subscribe through `watchQueue()` (2.5s polling fallback when disconnected).
- Booth/item tags are **plain-text only** (`APC-XXXXXX`) — Technicians confirm handovers via checklist without QR/barcode scanning.
- Same-account phone photo sync polls `api.collector.getPendingPhoto()` every 2 seconds and clears `pending_photos` on submission. Evidence images must be JPEG, PNG, or WebP under 500 KB and at most 1600px max dimension.
- Simulated camera capture buttons render only when `mockMode` is true (`VITE_DATA_MODE !== 'api'`).

## Environmental Impact & Reports

- Impact dashboards and printable PDF reports all reuse `environmentalReport()` from `src/lib/reporting.ts` (PDF-only environmental reporting; Audit Logs keep their separate CSV export in Operations).
- Only `REUSED` (nested `directReuse` + `repaired`) and `RECYCLED` items are aggregated, with `1.39 kg CO₂ / kg`, 9 canonical categories, 3 size tiers, hazardous item count, and 5 recyclable materials (`metalsKg`, `plasticsKg`, `pcbKg`, `batteriesKg`, `otherKg`).
- No salvage parts, DOE manifest filings, or monetary revenue fields exist in APCycle v3.
