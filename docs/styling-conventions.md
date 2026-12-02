# Styling conventions

This is the current, binding rule for **all new styling work** in this project — not a historical record of the Tailwind migration. Apply it to any new CSS or JSX you write.

## Tailwind import: theme + utilities only, no Preflight

`src/index.css` imports only two of Tailwind v4's three layers:

```css
@import 'tailwindcss/theme.css' layer(theme);
@import 'tailwindcss/utilities.css' layer(utilities);
```

`tailwindcss/preflight.css` is **deliberately not imported**. Tailwind's Preflight is broader than it looks: besides the `box-sizing`/`font: inherit` resets this repo's `AGENTS.md` already describes, it also sets `ol, ul, menu { list-style: none; }`, zeroes margin/padding/border on every element, forces `img, svg, video, … { display: block; }`, and resets heading font sizing. A concrete regression was found and is why Preflight stays off: `src/roles/collector/CollectorApp.tsx` and `src/roles/campus-user/pages/GuidePage.tsx` render bare `<ol>`/`<ul>` elements with no class and no CSS that sets `list-style`, so they render with the browser's default numbers/bullets today — Preflight would silently strip those bullets, and nothing in `src/styles/**` currently replaces them.

Adopting Preflight later is possible, but it needs its own scoped slice that starts with a full bare-element audit (lists, images, headings, form controls) across the whole `src/**/*.tsx` tree — not a drive-by addition. Do not add the Preflight import as part of an unrelated change.

Because Preflight isn't loaded, the six global resets in `@layer base` (see below) are the *only* thing providing that reset behavior today. Do not delete any of them as "Preflight duplicates" — they'd only become true duplicates once a future slice actually adopts Preflight.

## The CSS Cascade Layer order

`src/index.css` declares the explicit cascade layer hierarchy before all `@import` statements:

```css
@layer theme, base, legacy, components, utilities;
```

- `tailwindcss/theme.css` is imported into `layer(theme)`.
- `src/styles/base/01-tokens-and-reset.css` (which includes `:root` tokens and the `@layer base` global element resets) is imported into `layer(base)`.
- All remaining legacy stylesheets (`src/styles/shared/*` and `src/styles/roles/*`) are imported into `layer(legacy)` in their original cascade order.
- New custom component CSS (when genuinely required) belongs inside `@layer components` in the relevant module's CSS file — never unlayered.
- `tailwindcss/utilities.css` is imported into `layer(utilities)`, which outranks `theme`, `base`, `legacy`, and `components`, so Tailwind utilities always win without `!important`.

## The `--shadow-lg` cascade-layer collision

The project's own `:root` blocks (`01-tokens-and-reset.css`, `14-theme-cobalt.css`, `32-figma-final-theme.css`) and Tailwind's generated `theme` layer both define a custom property named `--shadow-lg`, with different values. Because `base` and `legacy` are ordered *after* `theme` in `@layer theme, base, legacy, components, utilities;`, the project's `:root` tokens (ending with `32-figma-final-theme.css` in `layer(legacy)`) outrank `layer(theme)` and win for every `--shadow-lg` consumer.

(There is no collision on bare `--radius`/`--shadow` — Tailwind's `theme.css` only defines those inside a `/* Deprecated */ @theme default inline reference { ... }` block, which Tailwind v4's `inline reference` modifier excludes from the actually-generated stylesheet.)

## Tailwind-First styling rules

- **Tailwind First:** Use Tailwind CSS utility classes directly in JSX for layout, spacing, flex/grid, typography, colors, borders, radii, and responsive behavior. Do not write custom CSS for standard utilities.
- **Custom breakpoints:** Use Tailwind arbitrary variants (`max-[767px]:flex`, `max-[460px]:...`, `max-[1000px]:...`, `max-[1100px]:...`) rather than redefining Tailwind's default breakpoints.
- **No new numbered patch files:** Do not create new numbered CSS files (e.g., `34-*.css`).
- **Custom CSS placement:** When custom CSS is genuinely required (complex animations, pseudo-elements, custom scrollbars, or multi-state components), place it in the relevant module's CSS file inside `@layer components` so Tailwind utilities can still override it.
- **Design tokens:** Register any new shared colors, shadows, or typography tokens in the theme/token layer rather than hardcoding them across component CSS files.

### Named color utilities and OKLCH rounding

Tailwind v4's default named color palette (`tailwindcss/theme.css`) is defined in OKLCH, not sRGB hex (e.g. `--color-green-500: oklch(72.3% 0.219 149.579)`). Using a named utility like `bg-green-500` in place of an original literal hex value risks a non-bit-exact color after the OKLCH→sRGB round-trip. When converting a rule with a literal color, use an arbitrary literal value instead of a named palette utility — `bg-[#22C55E]`, `text-[var(--muted)]` — and confirm the compiled CSS output matches the original value exactly (e.g. `.bg-\[#22C55E\]{background-color:#22c55e}`).

## Where hand-written CSS lives

`src/styles/**` is organized into numbered, cascade-ordered files imported in order from `src/index.css` (`base/01-tokens-and-reset.css` in `layer(base)`, and `roles/<role>/*.css` plus `shared/*.css` in `layer(legacy)`). Creating new numbered CSS files (e.g., `34-*.css`) is strictly prohibited; when custom CSS is genuinely required, place it in the relevant module's CSS file inside `@layer components`.

## See also

- `AGENTS.md`'s "Styling" section for the condensed house rule and the file-selection guidance for new styling.
- `.agents/tasks/tailwind-cleanup-2026-11-30/design.md` — the full migration design doc this page extracts from, including the complete classification table and edge cases (dynamic class composition, `prefers-reduced-motion`). That folder is gitignored scratch space and may not persist; this page is the durable copy of its decisions.
