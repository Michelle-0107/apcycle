# Code conventions

## The `@` path alias

`@` resolves to `./src` in both `tsconfig.json` (`paths: { "@/*": ["./src/*"] }`) and `vite.config.ts` (`resolve.alias`).

**Use `@/...` when an import crosses from one top-level `src/` folder into another** — e.g. a file under `src/roles/**` or `src/features/**` reaching into `shared/`, `types/`, `state/`, `lib/`, or `services/`:

```ts
import { Button } from '@/shared/components/Button'
import { useAppState } from '@/state/AppContext'
```

**Keep same-role/same-feature imports relative.** An import that stays inside the same role or feature folder — a role's own `../data`, `../types`, or `../components/X` pointed at its own `components/` folder — stays relative, not aliased:

```ts
import { campusItems } from '../data'
import type { CampusPage } from './types'
```

Rewriting these to `@/roles/campus-user/...` would make the code less locally readable for no benefit, and risks a rewrite script misfiring on short relative paths that were never part of the "relative path spaghetti" problem the alias is meant to solve. When extending this convention to new code, rewrite only the subtree-crossing case; leave local relative imports alone.

## `tsconfig.json`: no `baseUrl`

`tsconfig.json` does not set `baseUrl`. TypeScript deprecated `baseUrl` (removal planned for TypeScript 7.0), and this project's `paths` entry (`"@/*": ["./src/*"]`) already resolves relative to `tsconfig.json`'s own directory under `"moduleResolution": "bundler"` — `baseUrl` was never required for the alias to work. Do not re-add `baseUrl` to restore some other implicit-relative-resolution behavior; if an import isn't resolving, fix it with an explicit relative path or an `@/...` alias import instead, consistent with the rule above. Re-adding it would both reintroduce the deprecation warning and make import resolution depend on an implicit root that the rest of this convention deliberately avoids.

## `noUnusedLocals` / `noUnusedParameters`

Both are enabled in `tsconfig.json`. `tsc --noEmit` fails on unused imports, locals, and parameters — this is the project's automated guard against the kind of dead-code drift that accumulates silently otherwise (unused imports left behind after a refactor, props destructured but never read). If a parameter is intentionally unused but required by a shared call signature, prefix it with `_` (e.g. `_notify`) rather than disabling the check.

## See also

- `AGENTS.md`'s "Project Structure" section for which folders use the alias vs. stay relative, spelled out per role.
