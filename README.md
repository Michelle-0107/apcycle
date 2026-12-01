# APCycle Frontend

APCycle is a frontend prototype for an e-waste collection and management system at Asia Pacific University (APU). It demonstrates how campus users and staff can register and track e-waste, manage collection queues, assess items, and explore recycling rewards and environmental impact.

This repository contains the React frontend. It is a capstone project prototype and is not connected to a production backend or authentication service.

## Features

- Role-specific experiences for Campus Users, Collectors, Technicians, and Admins.
- Campus User dashboard, item list and details, QR queue flow, notifications, rewards, and leaderboard.
- Expandable leaderboard ranks, including ranks 4–6, skipped ranks, and the current user's position.
- Collector queue, item receiving, handover, and history screens.
- Technician assessment inbox, item scanning, assessment records, repairs, and recycling batches.
- Admin dashboard, environmental impact, user and staff, collection booth, rewards, recycling batch, and report screens.
- Demo sign-in and registration flows.

These screens demonstrate frontend workflows with sample data; they do not represent a live collection service.

## Tech stack

- React 19 and TypeScript
- Vite 8
- Tailwind CSS 4 through the Vite plugin, alongside project CSS stylesheets
- Recharts for charts and Lucide React for icons
- pnpm 10.34.3, pinned in `.mise.toml` and declared in `package.json`

## Project structure

```text
src/
├── data/          # Shared data types, seed data, and reward tiers
├── features/      # Authentication and registration screens
├── lib/           # Formatting and other small utilities
├── roles/         # Campus User, Collector, Technician, and Admin experiences
├── services/      # Mock API and browser persistence
├── shared/        # Components, configuration, and shared utilities
├── state/         # Shared application state and context
├── styles/        # Base, shared, and role-specific stylesheets
├── types/         # Application-level navigation and role types
├── App.tsx        # Sign-in view and role selection
├── index.css      # Stylesheet entry point
└── main.tsx       # React entry point
public/            # Static public assets
.figma/            # Figma Make and Code Layers configuration
```

## Prerequisites

- Node.js 22
- pnpm 10.34.3 (the version recorded in `.mise.toml`)

If you use [Mise](https://mise.jdx.dev/), run `mise install` from the repository root to install the versions in `.mise.toml`.

## Install and run locally

```bash
pnpm install
pnpm dev
```

Vite prints the local development URL in the terminal. The repository's Vite configuration defaults to port 8443 and can use the `PORT` environment variable where needed.

To create and serve a production build:

```bash
pnpm build
pnpm preview
```

To format the project with the configured formatter:

```bash
pnpm format
```

See `docs/` for styling, formatting, and code conventions (the Tailwind vs. hand-written CSS decision gate, the `@` path-alias rule, and the current state of `oxfmt`).

## Demo roles and data

On the sign-in screen, choose one of the four demo roles and enter any non-empty APU ID or email address. The current sign-in form does not validate credentials or authenticate against a server.

Shared campus-user rewards, redemptions, points history, and notifications are seeded in `src/data/seed.ts` and managed by the mock service in `src/services/mockApi.ts`. Changes to that state are stored in the browser's `localStorage` under `apcycle.demo.state`; use **Reset demo data** in the Campus User profile menu to restore the seed. Other role screens and the QR queue flow use frontend sample or in-memory state and do not persist as a shared backend record.

The demo data exists to make the prototype's screens and interactions explorable. It is not live APU data and should not be treated as a source of operational records.

## Development status and next steps

The current repository is a frontend prototype. Role screens and demo interactions are available, but authentication, shared persistence for collection and assessment workflows, and production backend integration are not implemented. The next integration step is to define backend API contracts for identity and role access, collection queues, registered items, technician assessments, status history, rewards, and environmental impact, then replace the relevant mock data flows with API-backed services.

The `.figma/` configuration supports the existing Figma Make and Code Layers workflow and is used by the Vite configuration; keep it with the project.

## Retro Blue public flow (Figma update)

- Public landing opens first. Desktop: sticky topbar, How it works / Booth slots smooth anchors, Sign in. Mobile: Sign in and Join Queue.
- Desktop login keeps the brand panel; mobile login shows only logo, form, and footer. Retro Blue (`v2`) is default. Earlier themes remain available through `?loginTheme=v1` or `?loginTheme=v3` for login only.
- Guest scanner uses browser `BarcodeDetector` and camera permission on HTTPS/localhost where supported. No network camera uploads. The local demo accepts QR text `APCYCLE:BOOTH:A` (or B/C/D); unsupported browsers may use the explicitly labelled demo controls. Queue #06, people ahead and wait time are sample data, not live. No guest queue backend or collector synchronisation is implemented; replace the mock payload and join/leave logic with backend services. Existing admin schedule data is static seed data; admin edits are not synchronised to the public page.
- Original four role apps and their existing mock data/functions are retained. The local illustration is included in `public/images/` (no temporary Figma URLs). Existing auth is a demo, not real authentication.
- Requires Node.js 22 compatible with Vite 8 (22.12+). Run `corepack enable`, `pnpm install`, `pnpm dev` from this directory, then open the address Vite prints. Alternatively `npm install` and `npm run dev`.
