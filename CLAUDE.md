# projects

TypeScript monorepo on Bun. Per the Claude Code best-practices guide, this root file stays lean — see per-package `CLAUDE.md` files (in each `apps/*` and `packages/*`) for local conventions, build/test commands, and gotchas.

## Workspace layout

```
projects/
├── apps/
│   ├── web/             # TanStack Start SPA (primary product UI)
│   ├── server/          # Hono + oRPC API, room WS
│   ├── rooms-worker/    # Cloudflare Worker + Durable Objects: guest Rooms (VITE_ROOM_HOST)
│   ├── static/          # Vite SPA host for game/timer packages
│   └── e2e/             # Playwright end-to-end suite
├── infra/
│   └── observability/   # OTel Collector + Prometheus + Tempo + Grafana (Compose and k8s)
└── packages/
    ├── api/             # oRPC routers + arktype/zod schemas (shared client/server)
    ├── auth/            # better-auth wiring + drizzle adapter
    ├── config/          # Shared tsconfig.base, vitest, tsdown configs
    ├── core-ui/         # ui-sdk wrappers (button, dialog, field, …) + agent bridge
    ├── db/              # drizzle schema + libsql client + db:* scripts
    ├── env/             # @t3-oss/env-core schemas (./server, ./web)
    ├── game-shell/      # Game pages + app chrome shared by web and static; RoomBackend seam
    ├── idle-rpg/        # Idle skilling game: pure engine + TanStack DB save + React UI
    ├── local-store/     # Browser saves: TanStack DB localStorage row collections + one-time legacy-key migration
    ├── room-client/     # Browser Room client: socket hook, endpoint, connection badge, Lobby hooks
    ├── room-protocol/   # arktype schemas for Room intents/events + limits
    ├── room-server/     # Room actor, registry, presence, WS upgrade
    ├── royalty/         # Card-game engine + React UI
    ├── tic-tac-toe/     # Game engine + React UI
    └── workout-timer/   # Timer engine + React UI
```

## Tooling

| Concern      | Tool                                                         |
| ------------ | ------------------------------------------------------------ |
| Runtime / PM | Bun (`bun@1.4.5`)                                            |
| Task runner  | Turbo (`turbo.json`)                                         |
| Linter       | **oxlint** (`oxlint.config.ts`, `@cloudflare/oxlint-config`) |
| Formatter    | **oxfmt** (`.oxfmtrc.json`)                                  |
| Typechecker  | **tsc** (`typescript@7`, native Go compiler)                 |
| Bundler      | **tsdown** (packages compile to `dist/`)                     |
| Pre-commit   | lefthook (`lefthook.yml`)                                    |
| Dep versions | Shared via `workspaces.catalog` in root `package.json`       |

## Root commands

All run from the repo root. They fan out via Turbo.

| Command                                                                 | Purpose                                                                                                                                           |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bun install`                                                           | Install all workspaces                                                                                                                            |
| `bun dev`                                                               | Build packages, then run all `dev` tasks                                                                                                          |
| `bun dev:web` / `dev:server`                                            | Scope `dev` to one app                                                                                                                            |
| `bun build`                                                             | Build everything                                                                                                                                  |
| `bun build:packages`                                                    | Build only `packages/*` (needed before app dev)                                                                                                   |
| `bun check`                                                             | **Full gate**: types, lint, format, knip, sherif, `check:*`, tests, build, doctor, `db:check`                                                     |
| `bun fix`                                                               | `oxlint --fix` + `oxfmt --write`                                                                                                                  |
| `bun lint` / `lint:fix`                                                 | oxlint                                                                                                                                            |
| `bun format` / `format:fix`                                             | oxfmt                                                                                                                                             |
| `bun check-types`                                                       | `turbo check-types` (tsc across all packages)                                                                                                     |
| `bun test`                                                              | `turbo test test:bun` (vitest + server `bun:test` + `scripts/` unit tests)                                                                        |
| `bun check:claude-md`                                                   | Fail if a workspace `CLAUDE.md` layout listing and the files disagree                                                                             |
| `bun check:ark`                                                         | `ark check` (ADR 0013) in web, static, rooms-worker: arktype definitions their builds can't precompile. Needs built packages                      |
| `bun check:skills`                                                      | Report skills that moved upstream: hashes each `skills-vendored.json` / `skills-lock.json` folder at HEAD (`gh api`). Exits 0; not in `check`     |
| `bun lint:workflows`                                                    | actionlint + zizmor over `.github/` (accepted findings: `.github/zizmor.yml`). Skips a tool not installed; CI installs both                       |
| `bun check:exports`                                                     | Fail if a package's `exports` and its build disagree (`house-style`)                                                                              |
| `bun knip`                                                              | Unused files, exports, and dependencies (`knip.jsonc`)                                                                                            |
| `bun run coverage`                                                      | Vitest v8 coverage; fails on a package under the 60% floor (or below its baseline if already under it) or a changed file under the floor          |
| `bun run coverage:update`                                               | Rewrite the baseline of packages below the floor; commit it when one of them improves                                                             |
| `bun sherif`                                                            | `package.json` hygiene: catalog drift, misplaced deps                                                                                             |
| `bun e2e`                                                               | Playwright suite (`apps/e2e`)                                                                                                                     |
| `bun db:push` / `db:studio` / `db:generate` / `db:migrate` / `db:local` | Drizzle / Turso, scoped to `@projects/db`                                                                                                         |
| `bun db:check`                                                          | Fail if the schema has changes with no committed migration                                                                                        |
| `bun up-deps`                                                           | `taze` minor upgrades across workspaces                                                                                                           |
| `bun obs:up` / `obs:down`                                               | Local observability stack (Grafana on :3002); see `infra/observability/CLAUDE.md`                                                                 |
| `bun load`                                                              | Load-test tic-tac-toe or Royalty Rooms on a running server (`--help`); see `apps/server/CLAUDE.md`                                                |
| `bun preview` / `preview:delete`                                        | Host the current branch as a Preview on Cloudflare, or remove it; see ADR-0011 and `apps/static/CLAUDE.md`                                        |
| `bun pr-media` / `pr-media:delete`                                      | Phone screenshots (light + dark) and GIFs of `@pr-media` e2e flows, posted inline on a PR; or remove a PR's media; see `apps/e2e/CLAUDE.md`       |
| `bun issue:status <N> <status>`                                         | Move an issue's card on the `Issues` board: `backlog`, `ready`, `in-progress`, `in-review`, `done` (`work-issue` runs it at the claim and the PR) |
| `bun analytics:royalty`                                                 | Royalty play KPIs from Workers Analytics Engine; see `apps/rooms-worker/CLAUDE.md`                                                                |
| `bun analytics:royalty-games`                                           | Summarize Royalty Game archives (every move, bots included) by who played                                                                         |

**Use `bun --filter <name> <script>`** to run a script in a single workspace (e.g. `bun --filter web dev`, `bun --filter @projects/db build`).

## Versions are pinned via the bun catalog

Shared dep versions live in `package.json` → `workspaces.catalog`. Individual packages reference them with `"catalog:"`. When bumping a shared dep, edit the catalog, not the per-package `package.json`.

## Conventions

- **House style** (`house-style` skill): duck/feature layout, file-size limits, blank-line groups, strict TS, fast tests. Loaded automatically when relevant; consult it before non-trivial code changes.
- **Domain language**: see `CONTEXT-MAP.md` at the repo root, which points to per-context `CONTEXT.md` files (currently `packages/royalty/` for the card game, `packages/idle-rpg/` for the idle game, and `apps/server/` for realtime Rooms).
- **Architectural decisions**: see `docs/adr/`.
- **Package boundaries are enforced by lint** (`no-restricted-imports` overrides in `oxlint.config.ts`): packages never import from `apps/`; game packages never import `@projects/game-shell`; Room kinds, engines and other server-safe modules import no React, DOM kit or hook (the rooms-worker bundles them into workerd). Extend the override list when a game gains a Room kind or engine.
- **arktype is precompiled** (`@ark/aot`) in `web`, `static` and `rooms-worker` builds, which read packages as compiled JS: build Types from static values and keep them in `.ts` modules. ADR 0013 has the rules; `bun check:ark` (in `bun check` and CI) lists every refusal.
- **Contributing / community files**: `CONTRIBUTING.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md`, `.github/` issue + PR templates. `AGENTS.md` points non-Claude agents here.
- **Claude Code settings**: shared team config (permissions, Stop hook, plugins) lives in `.claude/settings.json`; personal overrides go in the gitignored `.claude/settings.local.json`.
- **Issues**: tracked on GitHub Issues via the `gh` CLI (see `docs/agents/issue-tracker.md`). PRDs carry the `prd` label; their child slice issues are sub-issues that also link back via `Parent: #N`. Related PRDs are grouped into sprints (milestones) on the `Issues` project board.
- **Triage labels**: canonical roles `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix` (see `docs/agents/triage-labels.md`).
- **Auto-merge**: a PR labelled `automerge` squash-merges itself once `check` and `e2e` pass. Coding agents add it to low- and medium-risk PRs (UI changes included, with PR media) per `docs/agents/automerge.md`, never to high-risk or stacked ones, and say why in the PR body.

## Which skill for which step

The repo skills in `.claude/skills/` are canonical. When a personal plugin (e.g. superpowers, feature-dev) offers an overlapping skill, use the repo one. Skills installed by the `skills` CLI live in `.agents/skills/` (symlinked from `.claude/skills/`) and are pinned in `skills-lock.json`; skills copied from upstream and customized here are recorded in `skills-vendored.json`. Keep customized copies out of `skills-lock.json`: `skills install` restores every lock entry from upstream. Bump a CLI skill with `bunx skills@latest add <source> --skill <name> -a claude-code codex -y` (two agents, so it installs into `.agents/skills/` and symlinks Claude Code) after reading the upstream diff, and reconcile a customized one by hand.

| Step                                       | Use                                                           |
| ------------------------------------------ | ------------------------------------------------------------- |
| Stress-test an idea or plan                | `grill-with-docs` (updates `CONTEXT.md` / ADRs) or `grill-me` |
| Throwaway exploration                      | `prototype`                                                   |
| Write the PRD                              | `to-prd`                                                      |
| Slice a PRD into issues                    | `to-issues`                                                   |
| Label / ready issues for agents            | `triage`                                                      |
| Implement                                  | `tdd` (with `house-style`)                                    |
| Pick up and ship a `ready-for-agent` issue | `work-issue` (claims, builds via `tdd`, opens the PR)         |
| Debug a bug or perf regression             | `diagnose`                                                    |
| Refactor / architecture                    | `improve-codebase-architecture`, `zoom-out`                   |
| Web platform or React questions            | `modern-web-guidance`, `vercel-react-best-practices`          |
| Agent-operable UI (ui-sdk components)      | `ui-sdk` (wrappers live in `core-ui`)                         |
| Add or compose `core-ui` components        | `shadcn` (shadcn CLI with `--base ui-sdk`)                    |
| Library docs (TanStack, oRPC, drizzle…)    | `context7` plugin — don't trust memory for fast-moving deps   |
| Drive the browser / check UI               | `playwright` plugin                                           |
| Review own branch before PR                | `pr-review`; `pr-review-toolkit` agents for a deeper pass     |
| Review someone else's PR                   | `pr-review-pr`                                                |
| Merge-ready gate                           | `pr-ready`                                                    |
| Keep `CLAUDE.md` files current             | `claude-md-management` plugin                                 |
| Write or revise a skill                    | `write-a-skill`                                               |

Shared plugins (`enabledPlugins` in `.claude/settings.json`): `security-guidance`, `playwright`, `claude-md-management`, `pr-review-toolkit`, `context7`.

## Protected files

A `PreToolUse` hook (`.claude/hooks/guard-protected-files.sh`) blocks hand edits to `.env` / `.env.*` (templates allowed), `bun.lock` (run `bun install`), and drizzle migrations under `*/migrations/` (edit the schema, run `bun db:generate`).

## When you finish a turn

A `Stop` hook (`.claude/hooks/stop-fix-and-check.sh`) runs the full quality gate: `bun fix`, then `bun lint` (oxlint + anti-slop), `bun format`, `bun check-types`, `bun run test`, `bun doctor` (react-doctor, warnings block), `bun knip`, and `bun sherif`. `bun db:check` runs in CI only. Any failure blocks Stop and surfaces every error so you can resolve them before declaring done. Turns that leave HEAD and the working tree unchanged skip the gate.

## Maintenance

Update this file when:

- Adding or removing a workspace
- Replacing a core tool (linter, formatter, bundler, task runner, runtime)
- Adding a root-level `bun ...` script developers should know about

Per-workspace details (entry points, exports, local gotchas) belong in that workspace's own `CLAUDE.md`, not here.
