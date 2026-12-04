# projects

TypeScript monorepo on **Bun**. Web app, realtime server, guest Rooms on Cloudflare, and game packages, with shared schemas, auth, and DB layers.

For codebase orientation, conventions, and per-package gotchas, the source of truth is `CLAUDE.md` (root + per-workspace) and `docs/adr/`.

## Stack

| Layer         | Tool                                                                   |
| ------------- | ---------------------------------------------------------------------- |
| Runtime / PM  | Bun (`bun@1.4.5`) — see `package.json`                                 |
| Task runner   | Turbo (`turbo.json`)                                                   |
| Linter        | **oxlint** (`oxlint.config.ts`)                                        |
| Formatter     | **oxfmt** (`.oxfmtrc.json`)                                            |
| Typechecker   | **tsc** (`typescript@7`, native)                                       |
| Bundler       | **tsdown** (packages → `dist/`)                                        |
| Web           | TanStack Start + Vite + Tailwind v4, on TanStack Redact (ADR-0012)     |
| Server        | Hono + oRPC                                                            |
| Realtime      | Bun WebSockets + Room actor; guest Rooms on Durable Objects (ADR-0010) |
| Validation    | arktype 3, precompiled with `@ark/aot` (ADR-0013); zod for env         |
| DB            | Drizzle ORM + libsql (SQLite / Turso)                                  |
| Auth          | better-auth                                                            |
| Hosting       | GitHub Pages (`apps/static`), Cloudflare Workers + per-PR Previews     |
| Observability | OpenTelemetry → Collector → Prometheus + Tempo + Grafana (ADR-0009)    |
| Pre-commit    | lefthook                                                               |

## Workspaces

```
projects/
├── apps/
│   ├── web/             # TanStack Start SPA (primary product UI)
│   ├── server/          # Hono + oRPC API, room WS, OpenTelemetry
│   ├── rooms-worker/    # Cloudflare Worker + Durable Objects: guest Rooms (VITE_ROOM_HOST)
│   ├── static/          # Vite SPA host for game/timer packages (GitHub Pages, Previews)
│   └── e2e/             # Playwright end-to-end suite
├── infra/
│   └── observability/   # OTel Collector + Prometheus + Tempo + Grafana (Compose and k8s)
└── packages/
    ├── api/             # oRPC routers + arktype/zod schemas
    ├── auth/            # better-auth wiring + drizzle adapter
    ├── config/          # Shared tsconfig.base, vitest, tsdown configs
    ├── core-ui/         # ui-sdk wrappers + agent bridge
    ├── db/              # drizzle schema + libsql client + db:* scripts
    ├── env/             # @t3-oss/env-core schemas (./server, ./web)
    ├── game-shell/      # Game pages + app chrome shared by web and static; RoomBackend seam
    ├── idle-rpg/        # Idle skilling game: pure engine + TanStack DB save + React UI
    ├── local-store/     # Browser saves on TanStack DB localStorage collections
    ├── room-client/     # Browser Room client: socket hook, endpoint, Lobby hooks
    ├── room-protocol/   # arktype schemas for Room intents/events + limits
    ├── room-server/     # Room actor, registry, presence, origin checks, WS upgrade
    ├── royalty/         # Card-game engine + React UI
    ├── tic-tac-toe/     # Game engine + React UI
    └── workout-timer/   # Timer engine + React UI
```

Each `apps/*` and `packages/*` has its own `CLAUDE.md` with entry points, exports, and local commands.

## First-time setup

```bash
# 1. Install everything (also installs lefthook hooks via postinstall)
bun install

# 2. Create your local server env from the template
cp apps/server/.env.example apps/server/.env
#    Replace BETTER_AUTH_SECRET with a random value, e.g. `openssl rand -base64 32`.
#    DATABASE_URL=file:local.db creates apps/server/local.db (`*.db` is gitignored).

# 3. Generate the local SQLite file and apply migrations (idempotent)
bun db:init

# 4. Build packages, then start every app
bun dev
```

`bun dev` starts:

| App            | URL                               | Notes                                                             |
| -------------- | --------------------------------- | ----------------------------------------------------------------- |
| `web`          | <http://localhost:3001>           | Talks to the server at `VITE_SERVER_URL`                          |
| `server`       | <http://localhost:3000>           | API, auth, Bun-server Rooms (WS)                                  |
| `static`       | <http://localhost:5173/projects/> | Base path from `VITE_BASE_PATH` (default `/projects/`)            |
| `rooms-worker` | <http://localhost:8787>           | `wrangler dev`, local Durable Objects; no Cloudflare login needed |

Use `bun dev:web` or `bun dev:server` to start just one (each builds packages first).

`bun db:init` is the standard local-dev path — no external Turso CLI needed. If you specifically want the libsql HTTP server (e.g. to point Drizzle Studio at it), `bun db:local` runs `turso dev --db-file local.db` instead (requires the Turso CLI).

## Environment variables

Typed schemas live in `packages/env` (`@projects/env/server`, `@projects/env/web`); add new vars there, not as raw `process.env` reads. Empty strings count as unset. Never commit a real `.env`: `.env` and `.env*.local` are gitignored, and a Claude Code hook blocks edits to them (templates like `.env.example` are fine).

### Server — `apps/server/.env`

Copied from [`apps/server/.env.example`](apps/server/.env.example).

| Var                           | Required | Purpose                                                                                                 |
| ----------------------------- | -------- | ------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                | yes      | `file:local.db` (relative to `apps/server/`), or a Turso `libsql://` URL                                |
| `BETTER_AUTH_SECRET`          | yes      | ≥ 32 chars. Random for local dev; never reuse the prod value                                            |
| `BETTER_AUTH_URL`             | yes      | Public URL of the server (`http://localhost:3000`)                                                      |
| `CORS_ORIGIN`                 | yes      | The web app's origin (`http://localhost:3001`). Also the only origin allowed to open a Room WebSocket   |
| `NODE_ENV`                    | no       | `development` (default) / `production` / `test`                                                         |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | no       | OTLP/HTTP Collector URL, e.g. `http://localhost:4318` after `bun obs:up`. Unset = telemetry off         |
| `OTEL_SERVICE_NAME`           | no       | Defaults to `projects-server`                                                                           |
| `ROYALTY_ARCHIVE_DIR`         | no       | Folder for finished Royalty Game archives (e.g. `.data/royalty-games`, gitignored). Unset = no archives |

### Web and static — build-time `VITE_*`

Vite reads these from the shell or from an `.env.local` in the app folder (`apps/web/.env.local`, `apps/static/.env.local`). They are baked into the bundle, so restart `dev` after changing them.

| Var               | App         | Default                 | Purpose                                                                                                                                                                    |
| ----------------- | ----------- | ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `VITE_SERVER_URL` | web         | `http://localhost:3000` | API, auth, and chat Rooms                                                                                                                                                  |
| `VITE_ROOM_HOST`  | web, static | unset                   | rooms-worker URL. Set: tic-tac-toe and Royalty play signed-out guest Rooms (with Lobby) there. Unset: web uses the Bun server (sign-in required); static hides online play |
| `VITE_BASE_PATH`  | static      | `/projects/`            | Vite base + router basepath. Previews build with `/`; e2e expects `/projects/`                                                                                             |

To play guest Rooms locally against the `wrangler dev` started by `bun dev`:

```bash
echo 'VITE_ROOM_HOST=http://localhost:8787' > apps/web/.env.local
echo 'VITE_ROOM_HOST=http://localhost:8787' > apps/static/.env.local
```

### rooms-worker — Wrangler vars

| Var               | Where it's set                                                                                                                                                                                                                               |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ALLOWED_ORIGINS` | Comma-separated origins allowed to open a Room (one `*` may stand for a single DNS label). Production: `wrangler.jsonc`. Local: `bun --filter rooms-worker dev` passes `:3001`, `:5173`, `:4173`. Previews: set per Preview by `bun preview` |

Bindings (`ROOM`, `LOBBY`, `GAME_ARCHIVE` R2, `ROYALTY_ANALYTICS`) are declared in `apps/rooms-worker/wrangler.jsonc`; `wrangler dev` simulates them locally. Run `bun --filter rooms-worker types` after changing that file. See `apps/rooms-worker/CLAUDE.md`.

### Cloudflare tooling — shell env

Only needed for deploys, Previews, and analytics, never for `bun dev`.

| Var                            | Used by                                                                                                             |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| `CLOUDFLARE_WORKERS_SUBDOMAIN` | `bun preview` / `preview:delete` — the `<sub>` of `*.<sub>.workers.dev`                                             |
| `CLOUDFLARE_API_TOKEN`         | `bun preview` (or `bunx wrangler login` instead), `bun analytics:*` (Account Analytics: Read, R2: Read), CI deploys |
| `CLOUDFLARE_ACCOUNT_ID`        | Same as above, alongside the token                                                                                  |

CI reads `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID` from repo secrets (deploys skip when unset) and `VITE_ROOM_HOST` from a repo variable for the GitHub Pages build.

## Previews

A **Preview** is a branch hosted on Cloudflare: the static site plus its own guest Rooms, at `https://pr-<N>-projects-static.<subdomain>.workers.dev` (ADR-0011).

- On a PR: add the `preview` label. It redeploys on every push; removing the label or closing the PR deletes it.
- From your machine: `bun preview` (and `bun preview:delete`), with the Cloudflare vars above and the `royalty-games-preview` R2 bucket.

## Observability

`bun obs:up` starts the local OTel Collector + Prometheus + Tempo + Grafana (Docker Compose; Grafana on <http://localhost:3002>). Set `OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318` in `apps/server/.env` and restart the server. `bun obs:down` stops it. See `infra/observability/CLAUDE.md`.

## Root commands

All run from the repo root. They fan out via Turbo where applicable.

| Command                                 | Purpose                                                                                      |
| --------------------------------------- | -------------------------------------------------------------------------------------------- |
| `bun install`                           | Install all workspaces                                                                       |
| `bun dev`                               | Build packages, then run all `dev` tasks (web + server + static + rooms-worker)              |
| `bun dev:web` / `dev:server`            | Scope `dev` to one app                                                                       |
| `bun build`                             | Build everything                                                                             |
| `bun build:packages`                    | Build only `packages/*` (needed once before app dev)                                         |
| `bun check`                             | **Full gate**: types, lint, format, knip, sherif, `check:*`, test, build, doctor, `db:check` |
| `bun fix`                               | `oxlint --fix` + `oxfmt --write` — apply mechanical fixes                                    |
| `bun lint` / `lint:fix`                 | oxlint (read-only / autofix)                                                                 |
| `bun format` / `format:fix`             | oxfmt (read-only / autofix)                                                                  |
| `bun check-types`                       | tsc across all packages                                                                      |
| `bun test`                              | Vitest across all packages + server `bun:test` integration suite + `scripts/` tests          |
| `bun run coverage` / `coverage:update`  | Vitest v8 coverage against `coverage-baseline.json` / rewrite the baseline                   |
| `bun check:exports` / `check:claude-md` | Package `exports` match builds / `CLAUDE.md` layout listings match files                     |
| `bun knip`                              | Unused files, exports, and dependencies                                                      |
| `bun sherif`                            | `package.json` hygiene: catalog drift, misplaced deps                                        |
| `bun deps:audit`                        | `bun audit` at high severity, minus `audit-ignore.json`                                      |
| `bun e2e`                               | Playwright suite (`apps/e2e`); starts its own servers                                        |
| `bun db:init`                           | **Create local SQLite + apply migrations.** Idempotent.                                      |
| `bun db:local`                          | `turso dev --db-file local.db` — libsql HTTP server (Turso CLI req.)                         |
| `bun db:push`                           | `drizzle-kit push` — push schema directly (local dev only)                                   |
| `bun db:generate`                       | Generate migration SQL from schema changes                                                   |
| `bun db:migrate`                        | Apply migrations via drizzle-kit (production path)                                           |
| `bun db:studio`                         | Open Drizzle Studio                                                                          |
| `bun db:check`                          | Fail if the schema has changes with no committed migration                                   |
| `bun obs:up` / `obs:down`               | Local observability stack (Grafana on :3002)                                                 |
| `bun load`                              | Load-test tic-tac-toe or Royalty Rooms on a running server (`--help`)                        |
| `bun preview` / `preview:delete`        | Host the current branch as a Preview on Cloudflare, or remove it                             |
| `bun analytics:royalty`                 | Royalty play KPIs from Workers Analytics Engine                                              |
| `bun analytics:royalty-games`           | Summarize Royalty Game archives by who played                                                |
| `bun issue:next`                        | Pick the next unblocked `ready-for-agent` issue                                              |
| `bun up-deps` / `up-deps:major`         | `taze` minor (or major) upgrades across workspaces                                           |

To scope a script to one workspace: `bun --filter <name> <script>` (e.g. `bun --filter web dev`, `bun --filter @projects/db build`).

## Dep versions are pinned via the bun catalog

Shared dep versions live in `package.json` → `workspaces.catalog`. Individual packages reference them with `"catalog:"`. **Bump the catalog, not the per-package `package.json`.**

## Git hooks

`lefthook install` runs on `postinstall`, registering:

- **pre-commit**: `oxlint --fix` + `oxfmt --write` on staged files (auto-stages fixes)
- **pre-push**: type checks and tests for packages changed since `origin/main` and their dependents (`turbo --affected`; skip with `LEFTHOOK_EXCLUDE=affected git push`), plus `bun run scratch:sync` (mirrors GitHub issues to `.scratch/backup/`). `LEFTHOOK=0` skips every hook.

A Claude Code `Stop` hook also runs `bun fix`, then lint, format, check-types, test, doctor, knip, and sherif at the end of each AI-assisted turn.

## Domain language & decisions

- **Workspace overview & house style**: root `CLAUDE.md` and the `house-style` skill.
- **Domain terminology**: see `CONTEXT-MAP.md` → per-context `CONTEXT.md` files.
- **Architectural decisions**: `docs/adr/` — e.g. 0007 (server-authoritative Rooms), 0010 (guest Rooms on Durable Objects), 0011 (per-PR Previews), 0012 (TanStack Redact), 0013 (precompiled arktype).
- **Issues**: tracked on GitHub via the `gh` CLI; see `docs/agents/issue-tracker.md` and `docs/agents/triage-labels.md`.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Report security issues privately per [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
