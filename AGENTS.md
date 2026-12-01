# figma-make-app

React + Vite + Tailwind CSS project running inside Figma Make.

## Development Server

A Vite development server is **already running** on `$PORT` (default 8443). You don't need to start it manually.

- Preview URL: The user can access the running app through the preview panel
- Hot reload: Changes to source files are reflected immediately

## Project Structure

This is the canonical project structure. Start with task-relevant files below. Only follow imports or inspect other files when required, when a documented path is missing, or when the repository contradicts this guide.

- `src/main.tsx` - React entrypoint; imports `src/index.css` and mounts `src/App.tsx` into the `#root` element
- `src/App.tsx` - Primary application component; chooses between the auth flow (`src/features/auth`) and one of the four role apps (`src/roles/*`) based on signed-in role state
- `src/index.css` - Global CSS entrypoint; imports Tailwind's `theme.css`/`utilities.css` layers plus the numbered files under `src/styles/`, in cascade order
- `src/types/` - Domain types shared across features and roles (`index.ts`, e.g. `Role`, `AuthView`)
- `src/data/` - Mock seed data backing the mock API (`seed.ts`, `tiers.ts`, `types.ts`)
- `src/services/` - Mock backend layer (`mockApi.ts`) standing in for real HTTP calls
- `src/state/` - App-wide React context (`AppContext.tsx`)
- `src/lib/` - Small framework-agnostic helpers (`format.ts`)
- `src/features/auth/` - Sign-in/sign-up flow shown before a role is chosen (`AuthLayout.tsx`, `Login.tsx`, `Register.tsx`, `Recovery.tsx`, `SuccessScreen.tsx`)
- `src/roles/<role>/` - One folder per role (`admin`, `campus-user`, `collector`, `technician`), each with its own `*App.tsx` entry point, `components/`, `pages/`, and a role-scoped `data.ts`; `admin`, `collector`, and `technician` also have their own `types.ts` (`campus-user` imports its types from `@/data/types` instead)
- `src/shared/components/` - Reusable UI building blocks used across features and roles (`Button.tsx`, `Card.tsx`, `Modal.tsx`, `PageHeading.tsx`/`PageHeadingBase.tsx`, etc.)
- `src/shared/config/` - Shared static configuration (`roleDetails.tsx`)
- `src/shared/utils/` - Shared utility functions (`itemTone.ts`)
- `src/styles/` - Hand-written CSS, numbered and cascade-ordered, imported from `src/index.css`: `base/` (tokens and resets), `roles/<role>/` (per-role base and feature styles), and `shared/` (cross-role theme/shell/layout rules)
- `index.html` - Vite HTML shell containing the `#root` element and loading `src/main.tsx`
- `package.json` - Project dependencies and the Vite build, development, preview, and formatting scripts
- `vite.config.ts` - Vite configuration with React, Tailwind CSS v4, and Figma Make plugins plus the `@` alias (`@` → `./src`)
- `.mise.toml` - Toolchain versions for Node.js and pnpm

Imports that cross from one top-level `src/` folder into another (e.g. a file under `src/roles/**` or `src/features/**` reaching into `shared/`, `types/`, `state/`, `lib/`, or `services/`) use the `@` alias, e.g. `@/shared/components/Button`. Imports within the same role or feature folder (e.g. `../data`, `./types`) stay relative. See `docs/code-conventions.md` for the full alias rule, the `noUnusedLocals`/`noUnusedParameters` tsconfig policy, and why `tsconfig.json` has no `baseUrl`.

## Dependencies

- Runtime: React 19 and React DOM 19
- Styling: Tailwind CSS v4 with the `@tailwindcss/vite` plugin
- Build tooling: Vite 8, TypeScript 5.7, and `@vitejs/plugin-react`
- Formatting: oxfmt — see `docs/formatting.md` for what's configured and why `oxfmt --check` isn't wired into any gate

## Styling

This project uses **Tailwind CSS v4** utilities through the `@tailwindcss/vite` plugin configured in `vite.config.ts`, alongside the larger, pre-existing body of hand-written BEM-style CSS in `src/styles/**`. `src/index.css` imports Tailwind's `theme` and `utilities` layers only:

```css
@import 'tailwindcss/theme.css' layer(theme);
@import 'tailwindcss/utilities.css' layer(utilities);
```

Tailwind's Preflight (`tailwindcss/preflight.css`) is deliberately **not** imported — it would silently change rendering today (e.g. it removes default list bullets on the unstyled `<ul>`/`<ol>` elements used for the collector/campus-user guide lists, which nothing in `src/styles/**` currently restyles). Adopting Preflight is possible but needs its own scoped slice starting with a bare-element audit; see `.agents/tasks/tailwind-cleanup-2026-11-30/design.md` ("Decision 1") for the full investigation. This scaffold does not need a Tailwind config file or PostCSS config.

**House rule for new styling — prefer Tailwind, keep custom CSS where it isn't a clean match:**
- Use a Tailwind utility class directly in JSX when the rule is a single, static declaration whose selector isn't re-declared or overridden anywhere else in `src/styles/**`, and whose value maps onto Tailwind's default scale (spacing, color, etc.) or an arbitrary-value utility referencing the project's own CSS variables (e.g. `bg-[var(--primary)]`).
- Fall back to hand-written CSS in the matching `src/styles/roles/<role>/*.css` or `src/styles/shared/*.css` file whenever the rule: is re-declared/overridden by another file under the same class name, depends on a pseudo-element, `@keyframes`, or non-default timing, uses `:has()`/`:nth-child()`/`!important` cascade fights, or needs a breakpoint/value that doesn't map cleanly onto Tailwind's default scale (this project's breakpoints — `460px`, `767px`, `1000px`, `1100px` — don't match Tailwind's `sm`/`md`/`lg` defaults, so use an arbitrary variant like `max-[767px]:flex` rather than redefining the theme breakpoints).
- If converting a rule wouldn't render pixel-identical to the existing custom CSS, keep the custom CSS — don't force a conversion to save lines. This matches the project's own working rule: 如果不一样的就用回去customize的css ("if it isn't identical, go back to custom CSS").

See `docs/styling-conventions.md` for the full CONVERT-vs-KEEP-CUSTOM gate criteria (reproduced verbatim from the migration design doc) and the `--shadow-lg` cascade-layer collision note — this is the rule to apply to any new styling going forward, not just a historical record.

`src/styles/**` is organized into numbered, cascade-ordered files imported in order from `src/index.css`: `base/01-tokens-and-reset.css` (design tokens plus global resets), one `roles/<role>/*.css` set per role, and `shared/*.css` for rules shared across roles (theme, shell, dark surfaces, late audit patches). Add new custom CSS to the matching existing file, or the last-imported shared file for global overrides, rather than creating new numbered files without reason.

`src/main.tsx` imports `src/index.css`, so global font wiring belongs in `src/index.css`. Keep CSS `@import` statements first, then add any `@font-face` rules and font-family defaults there.

Tailwind emits utility classes in `@layer utilities`, and CSS outside any cascade layer (everything in `src/styles/**`) overrides every layer regardless of specificity. Global element styles — resets and defaults for `body`, headings, `button`, or `input` — live inside `@layer base { ... }` in `01-tokens-and-reset.css` so a conflicting Tailwind utility can still win on those elements. Because Preflight isn't loaded, these resets (`box-sizing: border-box`, `font: inherit` on form controls, etc.) are the only thing providing that behavior today — do not delete them as "Preflight duplicates"; they'd only become true duplicates if a later slice adopts Preflight.
