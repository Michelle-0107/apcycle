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

## The `@layer base` convention

Global element-level styles — resets and defaults for `body`, headings, `button`, `input`, and similar bare elements — live inside `@layer base { ... }` in `src/styles/base/01-tokens-and-reset.css`. Tailwind emits its utility classes into `@layer utilities`, and CSS outside any cascade layer (everything else in `src/styles/**`, including the `:root` token block in the same file) outranks every layered rule regardless of specificity. Putting the global resets inside `@layer base` means a conflicting Tailwind utility can still win against them on the same element; leaving component-level BEM rules unlayered (as they are) means they keep winning the cascade fights they already depend on throughout `src/styles/**`.

Do not move the `:root` token block into any layer. It needs to stay unlayered — see the `--shadow-lg` note below.

## The `--shadow-lg` cascade-layer collision

The project's own `:root` block (`src/styles/base/01-tokens-and-reset.css`) and Tailwind's generated theme layer both define a custom property named `--shadow-lg`, with different values. Because the project's `:root` block is unlayered and Tailwind's `theme.css` import is registered inside `layer(theme)`, the cascade-layers spec rule that *unlayered CSS always outranks every layered rule, regardless of source order*, means the project's own `--shadow-lg` value is what every element actually resolves to. This is not a bug and needs no fix — it's a direct consequence of the `:root` block staying unlayered. If a future change ever moves `:root` into a layer, this collision flips in Tailwind's favor and every `--shadow-lg` consumer in `src/styles/**` would silently pick up Tailwind's value instead.

(There is no collision on bare `--radius`/`--shadow` — Tailwind's `theme.css` only defines those inside a `/* Deprecated */ @theme default inline reference { ... }` block, which Tailwind v4's `inline reference` modifier excludes from the actually-generated stylesheet. Verified by inspecting a production build's compiled CSS: the generated `@layer theme { :root, :host { ... } }` block contains `--shadow-lg` and no bare `--radius`/`--shadow`.)

## The CONVERT vs. KEEP-CUSTOM gate

This is the actual decision procedure to use any time you're deciding whether a hand-written CSS rule should become a Tailwind utility class in JSX, reproduced verbatim from the migration's design document (`.agents/tasks/tailwind-cleanup-2026-11-30/design.md`, Decision 3) because the reasoning behind each criterion matters as much as the criterion itself:

> A candidate selector/property may be marked **CONVERT** only if **all** of the following hold; otherwise it is **KEEP-CUSTOM**:
>
> 1. **Single-occurrence across the whole cascade.** Grep every file under `src/styles/**/*.css` for the exact class name (not just the rule being converted). It must resolve to exactly one declared rule block for the property being converted — no other file (earlier or later) declares, extends, or overrides it for that property, including inside a different selector that still *contains* the class name (e.g. `.not-accepted ul`, `.sidebar .logo-mark`, `.unified-shell .bottom-nav`).
> 2. **No pseudo-element, keyframe, or custom-timing dependency.** No `::before`/`::after` content tricks, no `@keyframes`, no non-default easing/duration that Tailwind's default `ease-*`/`duration-*` scale doesn't reproduce exactly.
> 3. **No cross-cutting selector shape.** No `:has()`, `:nth-child()`, `:not()` compound logic, no `!important` tug-of-war with another file. These signal the rule is part of a layered override system, not a standalone, portable declaration.
> 4. **Values map onto Tailwind's scale, or an exact arbitrary-value utility.** A property converts either via Tailwind's default design tokens (spacing, standard colors) *or* via an arbitrary-value utility that references the project's own CSS variable verbatim (e.g. `bg-[var(--primary)]`, `rounded-[var(--r-control)]`) so no numeric value is silently rounded to a nearby Tailwind step. A value that's merely "close to" a Tailwind step (e.g. `17px` vs. `4 (16px)`) is **not** a match.
> 5. **The breakpoint, if any, is expressed as an arbitrary variant, not a semantic one.** Tailwind's default breakpoints (`sm`=640px, `md`=768px, `lg`=1024px, `xl`=1280px, `2xl`=1536px) do not match this project's actual breakpoints (`460px`, `767px`, `1000px`, `1100px`). Converting a responsive rule must use Tailwind's bracket syntax (e.g. `max-[767px]:flex`) against the exact existing pixel value. Redefining `--breakpoint-md`/`--breakpoint-lg` etc. in the theme layer to match the project's values is explicitly out of scope — it's a global, broad-blast-radius theme decision, not a "replace this one rule" change.
> 6. **The owning JSX usage is addressed as one unit.** If the class is applied via a static string in JSX, converting it means deleting the CSS rule and adding the exact equivalent utility classes to every call site (found via a repo-wide grep for the class name) in the same change. If the class is applied via dynamic composition (e.g. `` `button button--${variant} button--${size}` ``), every variant/size combination's full set of cascaded declarations (across every file that touches `.button`, `.button--primary`, `.button:disabled`, etc.) must be gathered and translated together — a partial conversion of only some modifiers is not permitted, since it would leave the remaining modifiers selecting a now-partially-deleted rule.

If converting a rule would not render pixel-identical to the existing custom CSS, keep the custom CSS. This matches the project's own working rule: 如果不一样的就用回去customize的css ("if it isn't identical, go back to custom CSS").

### Why this gate rejects rules that look simple

`.grid-full { grid-column: 1 / -1; }` looks like the cleanest possible CONVERT candidate — one property, one value, directly equivalent to Tailwind's `col-span-full`. It still fails criterion 1: two other files in `src/styles/roles/campus-user/` override `.profile-fields .grid-full` to `grid-column: auto` inside a `max-width` media query. Deleting the class from JSX and replacing it with a static `col-span-full` utility would silently break that responsive override, because the compound selector stops matching the moment the class name disappears from the markup. This pattern — a selector that looks standalone but is actually targeted by a compound selector in a different file — is the single most common reason real rules in this codebase fail the gate. Expect a low conversion rate: the architecture is cascade-order-dependent and `!important`-heavy by design, with the same BEM class routinely re-declared across 2–6 files for theming, responsive, and dark-surface overrides. That outcome is the gate working correctly, not a shortfall.

### Named color utilities and OKLCH rounding

Tailwind v4's default named color palette (`tailwindcss/theme.css`) is defined in OKLCH, not sRGB hex (e.g. `--color-green-500: oklch(72.3% 0.219 149.579)`). Using a named utility like `bg-green-500` in place of an original literal hex value risks a non-bit-exact color after the OKLCH→sRGB round-trip. When converting a rule with a literal color, use an arbitrary literal value instead of a named palette utility — `bg-[#22C55E]`, `text-[var(--muted)]` — and confirm the compiled CSS output matches the original value exactly (e.g. `.bg-\[#22C55E\]{background-color:#22c55e}`).

## Where hand-written CSS lives

`src/styles/**` is organized into numbered, cascade-ordered files imported in order from `src/index.css`: `base/01-tokens-and-reset.css` (design tokens plus global resets), one `roles/<role>/*.css` set per role, and `shared/*.css` for rules shared across roles (theme, shell, dark surfaces, late audit patches). Add new custom CSS to the matching existing file, or the last-imported shared file for global overrides, rather than creating new numbered files without reason.

## See also

- `AGENTS.md`'s "Styling" section for the condensed house rule and the file-selection guidance for new styling.
- `.agents/tasks/tailwind-cleanup-2026-11-30/design.md` — the full migration design doc this page extracts from, including the complete classification table and edge cases (dynamic class composition, `prefers-reduced-motion`). That folder is gitignored scratch space and may not persist; this page is the durable copy of its decisions.
