# APCycle v3 Frontend

APCycle v3 is the React + Vite + Tailwind CSS v4 frontend for Asia Pacific University's (APU) campus e-waste collection, repair, and certified recycling platform.

It operates as a single-booth campus system (**Atrium Booth A · Level 3 Atrium**, Mon/Wed/Fri, `09:00–11:00` & `15:00–17:00 MYT`) across 4 isolated staff/campus roles plus an anonymous guest walk-in queue.

## Key v3 Scope & Features

- **Campus User & Anonymous Guest:**
  - Self-registration with 24-hour APU email verification, password reset, and permanent-ban login notice (`ACCOUNT_BANNED`).
  - Priority pre-booking (`B001`–`B005`, 1–5 declared `DEC-xxx` items, strict `< 23:59 MYT` cutoff) and anonymized live queue board (`Now Calling`, `Up Next`, position) with 45-second rotating booth codes.
  - Item tracking (`Received` → `Handed Over` → `Inspecting` / `Under Repair` → `Reused` / `Awaiting Batch` → `Recycled`, plus `REJ-xxxx` rejections) showing both Eco-Points and Reward Points credited 1:1.
  - **Digital vouchers & passes only** (`VCH-XXXXX`, vendor-scanned QR codes valid until `expires_at`, disabled once `EXPIRED`). No physical merchandise pickup scanning.
  - Collective rolling 6-month strike window (resets from latest strike or unsuspension, paused while suspended; Strike 3/4 suspend, Strike 5 permanent ban).
- **Collector:**
  - Dynamic weekly claim cap derived from Virtual Deposit Stake (`min(3, floor(deposit_stake_pts / 25))`, starts at `75 pts`).
  - Live booth controls (`Pause` / `Resume` keyed by slot `SLT-XXXX`, `WAITING` + `SKIPPED` unified queue order, empty-queue direct walk-in).
  - Counter intake (`COL-16` acceptance with plain-text `APC-XXXXXX` tag label + `COL-15` rejection), same-account `pending_photos` 2-second polling sync, Priority resolved summary kept visible until `Complete Visit & Call Next`.
  - Two-box handover (`Normal Box` / `Fireproof Box`) auto-assigned to the least-loaded active Technician.
- **Technician:**
  - Handover review drawer with checklist confirmation (**no item QR/barcode scanning**).
  - Single-point bench weighing (2-decimal precision, `initial_weight_kg` preserved after first weigh), read-only `category` / `size_tier` / `is_hazardous`, data wipe compliance, dual-track repair (`SOFTWARE` / `HARDWARE`, max once each), and explicit 5-material sorting (`Metals`, `Plastics`, `PCB`, `Batteries`, `Other` + mandatory `otherNote` when `> 0`).
  - No salvage parts harvesting.
  - Irreversible recycling batches (`RB-xxx`) with mandatory `handoverPhoto` and auto-generated E-Receipt (`RCP-RB-xxx`, private to Technician & Admin).
- **Admin:**
  - Staff invitation (Collector, Technician, Admin) with 24-hour self-activation and `Resend Invite` support for all `INVITED` staff roles.
  - System settings with named Eco rates (`directReuse`, `repairedToReuse`, `recycled` in `pts/kg`), fixed stake-based claim cap, and soft-deleted Authorized Recyclers.
  - Schedule oversight with emergency backup reassignment on closed slots, 3-tier reassignment (including Tier 1 `HANDOVER_SUBMITTED` whole-handover reassignment), filterable immutable Audit Logs + `COL-15` Rejections photo viewer, and maker-checker `Confirm Recycle` only (no DOE filings or monetary sale metrics).
  - Live Environmental Impact & Reports powered by shared `environmentalReport()` aggregation (`REUSED` [with `Direct Reuse` + `Repaired`] vs `RECYCLED`, `1.39 kg CO₂/kg`, 9 categories, 3 size tiers, hazardous count, 5 materials) with printable PDF exports (PDF-only for environmental reporting; Audit Logs keep CSV export separately).
- **Staff Payouts:** Self-service `1 pt = RM 1.00` cash withdrawals (`PAY-xxxx`, up to 2 decimal places) available to both active and deactivated Collectors/Technicians.

## Tech Stack

- React 19, TypeScript 5.7, Vite 8
- Tailwind CSS v4 (`@tailwindcss/vite`, Preflight intentionally disabled)
- Lucide React icons

## Project Structure

```text
frontend/src/
├── data/          # Seed data (mock mode) and tier thresholds
├── features/      # Auth (login, register, verify, activate, recovery) & public landing/guest queue
├── lib/           # Formatters, shared cutoff/cap/settlement/report helpers, image compression, demoClock
├── roles/         # campus-user, collector, technician, admin apps
├── services/      # Typed API contract (contract.ts), mockApi.ts, httpApi.ts, watchQueue
├── shared/        # Shared AppShell, modals, OpsPoints, BatchArtifacts, DeviceFields, ItemTagPrint
├── state/         # AppContext (Workspace provider wired to watchQueue)
├── styles/        # base/foundation.css (tokens and resets)
├── types/         # Canonical v3 domain and navigation types
├── App.tsx        # Deep-link parser, public/auth/role router
└── index.css      # Tailwind layer imports
backend/app/
backend/tests/
docs/
├── sql/
├── api-contract.md   # Generated REST contract matching frontend/src/services/contract.ts
└── data-layer.md     # Frontend data layer and mock/API switching overview
```

## Running Locally

```bash
cd frontend
npm install
npm run dev
```

Build and typecheck from `frontend/`:

```bash
npx tsc --noEmit
npm run build
```

## Data Modes (`mock` vs `api`)

- Default (`VITE_DATA_MODE !== 'api'`): runs against `frontend/src/services/mockApi.ts` with `localStorage` persistence and demo-only helpers (such as the simulated camera button and demo account switcher).
- API mode (`VITE_DATA_MODE=api`): calls the REST endpoints defined in `docs/api-contract.md` via `frontend/src/services/httpApi.ts`. Simulated camera controls and demo-only UI are automatically hidden.
