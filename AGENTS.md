# APCycle Frontend

React + Vite + Tailwind CSS project.

## Project Structure

This is the canonical project structure. Start with task-relevant files below. Only follow imports or inspect other files when required, when a documented path is missing, or when the repository contradicts this guide.

- `src/main.tsx` - React entrypoint; imports `src/index.css` and mounts `src/App.tsx` into the `#root` element
- `src/App.tsx` - Primary application component; routes between the public landing/queue flow (`src/features/public`), the auth flow (`src/features/auth`), and one of the four role apps (`src/roles/*`) based on signed-in role state
- `src/index.css` - Global CSS entrypoint; declares `@layer theme, base, components, utilities;`, imports Tailwind's `theme.css`/`utilities.css` layers and `src/styles/base/01-tokens-and-reset.css` into `layer(base)`
- `src/types/` - Navigation/role types (`index.ts`, e.g. `Role`, `AuthView`, `CampusPage`) and shared domain types (`domain.ts`), re-exported via `@/types`
- `src/data/` - Mock seed data backing the mock API (`seed.ts`, `tiers.ts`)
- `src/services/` - Mock backend layer (`mockApi.ts`) standing in for real HTTP calls
- `src/state/` - App-wide React context (`AppContext.tsx`)
- `src/lib/` - Small framework-agnostic helpers (`format.ts`, `itemTone.ts`)
- `src/features/auth/` - Sign-in/sign-up flow shown before a role is chosen (`AuthLayout.tsx`, `Login.tsx`, `Register.tsx`, `Recovery.tsx`, `SuccessScreen.tsx`)
- `src/features/public/` - Public landing page, guest QR scanner, and guest queue ticket flow (`PublicPages.tsx`, `PublicChrome.tsx`, `LandingSection.tsx`, `GuestScanner.tsx`, `GuestQueueTicket.tsx`, `booths.ts`, `publicStyles.ts`)
- `src/roles/<role>/` - One folder per role (`admin`, `campus-user`, `collector`, `technician`), each with its own `*App.tsx` entry point, `components/`, `pages/`, and a role-scoped `data.ts`; `admin`, `collector`, and `technician` also have their own `types.ts` (`campus-user` imports its types from `@/types` instead)
- `src/shared/components/` - Reusable UI building blocks used across features and roles (`Button.tsx`, `Card.tsx`, `Modal.tsx`, `PageHeading.tsx`, etc.)
- `src/shared/config/` - Shared static configuration (`roleDetails.tsx`)
- `src/styles/` - Contains `base/01-tokens-and-reset.css` (design tokens, base element resets, keyframes, and shared base rules), imported into `layer(base)` from `src/index.css`
- `index.html` - Vite HTML shell containing the `#root` element and loading `src/main.tsx`
- `package.json` - Project dependencies and the Vite build, development, preview, and formatting scripts
- `vite.config.ts` - Vite configuration with React and Tailwind CSS v4 plugins plus the `@` alias (`@` → `./src`)

Imports that cross from one top-level `src/` folder into another (e.g. a file under `src/roles/**` or `src/features/**` reaching into `shared/`, `types/`, `state/`, `lib/`, or `services/`) use the `@` alias, e.g. `@/shared/components/Button`. Imports within the same role or feature folder (e.g. `../data`, `./types`) stay relative. See `docs/code-conventions.md` for the full alias rule, the `noUnusedLocals`/`noUnusedParameters` tsconfig policy, and why `tsconfig.json` has no `baseUrl`.

## Dependencies

- Runtime: React 19 and React DOM 19
- Styling: Tailwind CSS v4 with the `@tailwindcss/vite` plugin
- Build tooling: Vite 8, TypeScript 5.7, and `@vitejs/plugin-react`
- Formatting: oxfmt — see `docs/formatting.md` for what's configured and why `oxfmt --check` isn't wired into any gate

## Styling

This project uses **Tailwind CSS v4** utilities through the `@tailwindcss/vite` plugin configured in `vite.config.ts`, alongside the shared tokens and base resets in `src/styles/base/01-tokens-and-reset.css`. `src/index.css` imports Tailwind's `theme` and `utilities` layers only:

```css
@layer theme, base, components, utilities;
@import "tailwindcss/theme.css" layer(theme);
@import "tailwindcss/utilities.css" layer(utilities);
@import "./styles/base/01-tokens-and-reset.css" layer(base);
```

**Preflight Policy:** Tailwind's Preflight (`tailwindcss/preflight.css`) remains **intentionally disabled** — do NOT replace the split imports with `@import "tailwindcss";`. Preflight would silently strip native `<ul>`/`<ol>` list styles in `CollectorApp.tsx` and `GuidePage.tsx`. Because Preflight isn't loaded, the global resets inside `@layer base { ... }` in `01-tokens-and-reset.css` (`box-sizing: border-box`, `font: inherit` on form controls, etc.) are the only thing providing that behavior — do not delete them. This scaffold does not need a Tailwind config file or PostCSS config.

**Styling Governance (Tailwind-First):**

- **Tailwind First:** Use Tailwind CSS utility classes directly in JSX for layout, spacing, flex/grid, typography, colors, borders, radii, and responsive behavior (use arbitrary variants like `max-[767px]:flex` for the project's breakpoints `460px`, `767px`, `1000px`, `1100px`, and arbitrary values like `bg-[var(--primary)]` where needed). Do not write custom CSS for standard utilities.
- **No New Numbered Patch Files:** Strictly prohibit creating new numbered CSS files (e.g., `34-*.css`).
- **Custom CSS Placement:** When custom CSS is genuinely required (complex animations, pseudo-elements, custom scrollbars, or multi-state components), place it in the relevant module's CSS file inside `@layer components` — never unlayered — so Tailwind utilities in `@layer utilities` always remain able to override it.
- **Design Tokens:** Any new shared colors, shadows, or typography tokens must be registered in `src/styles/base/01-tokens-and-reset.css` rather than hardcoded across component CSS files. Note that `base` sits above `theme` in the `@layer` order, so project `:root` tokens (such as `--shadow-lg`) override Tailwind's `theme.css` defaults.
- **Cascade Order:** `src/styles/base/01-tokens-and-reset.css` is imported into `layer(base)`, ensuring `@layer utilities` always takes priority over base rules without `!important`.
- **Global Fonts:** `src/main.tsx` imports `src/index.css`, so global font wiring belongs in `src/index.css` (keep the `@layer` declaration first, followed by `@import` statements, then any `@font-face` rules).
