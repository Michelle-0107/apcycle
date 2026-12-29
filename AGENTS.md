# APCycle Frontend

React + Vite + Tailwind CSS project.

## Mandatory Reading Before Any UI/Styling Task

Before making any UI/UX, layout, responsive, Tailwind styling, skeleton, or copy change, **you MUST read `docs/ui-guardrails.md`** (alongside `docs/styling-conventions.md`). It defines the frozen backend/data files (Zone A), high-risk mixed presentation files (Zone B), API contract integrity rules, zero-dead-code rules, and mandatory pre-completion verification gates.

## Project Structure

This is the canonical project structure. Start with task-relevant files below. Only follow imports or inspect other files when required, when a documented path is missing, or when the repository contradicts this guide.

- `frontend/src/main.tsx` - React entrypoint; imports `frontend/src/index.css` and mounts `frontend/src/App.tsx` into the `#root` element
- `frontend/src/App.tsx` - Primary application component; routes between the public landing/queue flow (`frontend/src/features/public`), the auth flow (`frontend/src/features/auth`), and one of the four role apps (`frontend/src/roles/*`) based on signed-in role state
- `frontend/src/index.css` - Global CSS entrypoint; declares `@layer theme, base, components, utilities;`, imports Tailwind's `theme.css`/`utilities.css` layers, `@fontsource-variable/plus-jakarta-sans`, and `frontend/src/styles/base/foundation.css` into `layer(base)`
- `frontend/src/types/` - Navigation/role types (`index.ts`, e.g. `Role`, `AuthView`) and canonical v3 domain types (`domain.ts`), re-exported via `@/types`
- `frontend/src/data/` - Browser-persisted mock seed database (`mockDb.ts`), demo scenario presets (`demoScenarios.ts`), and lifetime Eco-Points tier thresholds (`tiers.ts`)
- `frontend/src/services/` - API contract (`contract.ts`), live fetch/SSE HTTP client (`httpApi.ts`), browser-persisted mock backend (`mockApi.ts`), and mode-switching entrypoint (`index.ts`, controlled by `VITE_DATA_MODE`)
- `frontend/src/state/` - App-wide React `Workspace` context (`AppContext.tsx`) managing dashboard state, `run()`/`refresh()`, and realtime `watchQueue` subscriptions
- `frontend/src/lib/` - Framework-agnostic helpers (`demoClock.ts`, `format.ts`, `image.ts`, `itemTone.ts`, `reporting.ts`, `urlState.ts`)
- `frontend/src/features/auth/` - Auth flow shown before a role session is active (`AuthLayout.tsx`, `AuthFormSkeleton.tsx`, `Login.tsx`, `Register.tsx`, `Recovery.tsx`, `VerifyEmail.tsx`, `StaffActivateAccount.tsx`)
- `frontend/src/features/public/` - Public landing page, guest QR scanner, guest queue ticket flow, and skeletons (`PublicPages.tsx`, `PublicChrome.tsx`, `LandingPage.tsx`, `GuestScanner.tsx`, `GuestQueueTicket.tsx`, `booths.ts`, `classNames.ts`, `skeletons.tsx`)
- `frontend/src/roles/<role>/` - One folder per role (`admin`, `campus-user`, `collector`, `technician`), each with its own `*App.tsx` entry point and `pages/`; `admin` also includes a role-scoped `components/` folder (`AdminBadges.tsx`, `AdminDrawer.tsx`, `adminMetrics.ts`, `PasskeyGateModal.tsx`, `reportUtils.ts`). All roles import domain types from `@/types` and workspace/API helpers from `@/state/AppContext` and `@/services`
- `frontend/src/shared/components/` - Reusable UI building blocks used across features and roles (`AppShell.tsx`, `Button.tsx`, `Card.tsx`, `CenteredModal.tsx`, `OverlaySheet.tsx`, `ConfirmDialog.tsx`, `Modal.tsx`, `OpsPoints.tsx`, `BatchArtifacts.tsx`, `DemoControl.tsx`, `StaffUserMenu.tsx`, `skeletons/`, etc.)
- `frontend/src/shared/config/` - Shared static configuration (`roleDetails.tsx`)
- `frontend/src/styles/` - Contains `base/foundation.css` (design tokens, base element resets, keyframes, and shared base rules), imported into `layer(base)` from `frontend/src/index.css`
- `frontend/scripts/` - Contract check and verification scripts (`api-contract.mjs`, `smoke.mjs`, `browser.mjs`)
- `frontend/public/`, `frontend/package-lock.json`, `frontend/.oxfmtrc.json`
- `backend/app/`, `backend/tests/`, `backend/requirements.txt`
- `docs/sql/`
- `docs/` - Repository governance and technical documentation (`ui-guardrails.md`, `api-contract.md`, `data-layer.md`, `styling-conventions.md`, `code-conventions.md`, `formatting.md`)
- `frontend/index.html` - Vite HTML shell containing the `#root` element and loading `frontend/src/main.tsx`
- `frontend/package.json` - Project dependencies and scripts run from `frontend/` (`dev`, `build`, `preview`, `format`, `typecheck`, `contract`, `test:smoke`, `test:browser`)
- `frontend/vite.config.ts` - Vite configuration with React and Tailwind CSS v4 plugins plus the `@` alias (`@` → `./src`)

Imports that cross from one top-level `frontend/src/` folder into another (e.g. a file under `frontend/src/roles/**` or `frontend/src/features/**` reaching into `shared/`, `types/`, `state/`, `lib/`, or `services/`) use the `@` alias, e.g. `@/shared/components/Button`. Imports within the same role or feature folder (e.g. `../components/AdminDrawer`, `./DashboardPage`) stay relative. See `docs/code-conventions.md` for the full alias rule, the `noUnusedLocals`/`noUnusedParameters` tsconfig policy, and why `frontend/tsconfig.json` has no `baseUrl`.

## Dependencies

- Runtime: React 19 and React DOM 19
- Styling: Tailwind CSS v4 with the `@tailwindcss/vite` plugin
- Build tooling: Vite 8, TypeScript 5.7, and `@vitejs/plugin-react`
- Formatting: oxfmt — see `docs/formatting.md` for what's configured and why `oxfmt --check` isn't wired into any gate

## Styling

This project uses **Tailwind CSS v4** utilities through the `@tailwindcss/vite` plugin configured in `frontend/vite.config.ts`, alongside the shared tokens and base resets in `frontend/src/styles/base/foundation.css`. `frontend/src/index.css` imports Tailwind's `theme` and `utilities` layers only:

```css
@layer theme, base, components, utilities;
@import "tailwindcss/theme.css" layer(theme);
@import "tailwindcss/utilities.css" layer(utilities);
@import "./styles/base/foundation.css" layer(base);
```

**Preflight Policy:** Tailwind's Preflight (`tailwindcss/preflight.css`) remains **intentionally disabled** — do NOT replace the split imports with `@import "tailwindcss";`. Preflight would silently strip native `<ul>`/`<ol>` list styles in `CollectorApp.tsx` and `GuidePage.tsx`. Because Preflight isn't loaded, the global resets inside `@layer base { ... }` in `foundation.css` (`box-sizing: border-box`, `font: inherit` on form controls, etc.) are the only thing providing that behavior — do not delete them. This scaffold does not need a Tailwind config file or PostCSS config.

**Styling Governance (Tailwind-First):**

- **Tailwind First:** Use Tailwind CSS utility classes directly in JSX for layout, spacing, flex/grid, typography, colors, borders, radii, and responsive behavior (use arbitrary variants like `max-[767px]:flex` for the project's breakpoints `460px`, `767px`, `1000px`, `1100px`, and arbitrary values like `bg-[var(--primary)]` where needed). Do not write custom CSS for standard utilities.
- **No New Numbered Patch Files:** Strictly prohibit creating new numbered CSS files (e.g., `34-*.css`).
- **Custom CSS Placement:** When custom CSS is genuinely required (complex animations, pseudo-elements, custom scrollbars, or multi-state components), place it in the relevant module's CSS file inside `@layer components` — never unlayered — so Tailwind utilities in `@layer utilities` always remain able to override it.
- **Design Tokens:** Any new shared colors, shadows, or typography tokens must be registered in `frontend/src/styles/base/foundation.css` rather than hardcoded across component CSS files. Note that `base` sits above `theme` in the `@layer` order, so project `:root` tokens (such as `--shadow-lg`) override Tailwind's `theme.css` defaults.
- **Cascade Order:** `frontend/src/styles/base/foundation.css` is imported into `layer(base)`, ensuring `@layer utilities` always takes priority over base rules without `!important`.
- **Global Fonts:** `frontend/src/main.tsx` imports `frontend/src/index.css`, so global font wiring belongs in `frontend/src/index.css` (keep the `@layer` declaration first, followed by `@import` statements, then any `@font-face` rules).
