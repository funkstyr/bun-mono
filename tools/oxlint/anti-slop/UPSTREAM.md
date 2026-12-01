# anti-slop (vendored)

- Source: https://github.com/dmmulroy/anti-slop
- Commit: `63dbb09f73438e550a6991dc6d778f979ffbf183` (per `skills-lock.json` entry `install-anti-slop`)
- Copied from: `.agents/skills/install-anti-slop/assets/anti-slop/` via the skill's `scripts/install.mjs`, unmodified (byte-identical at install time, 2026-12-01).
- Installed plugin entry points (registered in `oxlint.config.ts` → `jsPlugins`):
  - `anti-slop` → `./tools/oxlint/anti-slop/index.ts`
  - `anti-slop-effect` → `./tools/oxlint/anti-slop/effect/index.ts` (enabled because `effect` is a direct dependency of `apps/server`, `apps/web`, `packages/api`)
- Peer dependency: `@oxlint/plugins` pinned exactly to the installed `oxlint` version (1.96.0). Bump both together.
- Intentional deviations: since adopting `@cloudflare/oxlint-config` (whose `quality/*`
  rules are anti-slop ports), only the rules the preset lacks are enabled here:
  `no-module-mocking`, `no-runtime-typeof`, `no-shape-in-symbol-names`,
  `no-unknown-parameters`, `require-readable-spacing`,
  `require-safety-comment-for-type-assertion`, and the Effect rules. The rule
  sources themselves are unmodified.

Nested `vendor/eslint-stylistic/` keeps its own `LICENSE` and `UPSTREAM.md`.
