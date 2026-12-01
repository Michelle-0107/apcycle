# Formatting

## What's configured

`oxfmt` is the project's formatter (`package.json`'s `"format"` script). `.oxfmtrc.json` is committed with `{ "singleQuote": true, "semi": false }`, matching the project's actual house style (single quotes, no semicolons) observed consistently across the codebase.

## `oxfmt --check` is intentionally not wired into any gate

Running `oxfmt --check src` with the committed config still flags roughly 97% of source files (109 of 112) as unformatted. This is not a missing setting — it's a structural mismatch between the project's actual authoring style and oxfmt's line-wrapping model. The codebase's house style packs JSX and component bodies onto dense single lines, some 200–1,600+ characters long; oxfmt's formatting model wraps and breaks these onto multiple lines. Fixing the `.oxfmtrc.json` quote/semicolon settings (which was done) cannot resolve this, because the disagreement isn't about quote style — it's about whether a given JSX expression should be one line or many.

Given that, `oxfmt --check` is **deliberately not wired into any script, lint gate, or CI step**. This was a conscious decision, not an oversight: running `oxfmt --write` for real would rewrite nearly the entire repo's line-wrapping style, which nobody asked for, and is a decision to make on its own, separately, if the project ever wants to adopt oxfmt's formatting wholesale rather than just its config scaffold.

**For future agents/contributors:** don't assume formatting is enforced anywhere in this repo (no script fails a build or commit over formatting), and don't treat the ~97%-unformatted count as 97% real violations needing individual fixes — it's one structural disagreement repeated across almost every file. If you want to actually adopt oxfmt's formatting, that's a deliberate, repo-wide, separately-scoped decision; don't fix it piecemeal as a side effect of an unrelated change.

## `$schema` path note

`.oxfmtrc.json`'s `$schema` field points at `./node_modules/oxfmt/configuration_schema.json`, which is machine-local and will dangle (404/unresolved) on a fresh clone until `npm install`/`pnpm install` runs. This only affects editor tooltips/autocomplete for the config file itself — it has no effect on `oxfmt`'s actual behavior.
