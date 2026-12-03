# apps/server

Hono + oRPC API server on Bun. Wires up `@projects/api` routers, `@projects/auth`, and the room WebSocket route.

## Layout

```
src/
├── index.ts            # Hono app entry — composes oRPC, auth, room WS upgrade
├── telemetry.ts        # OpenTelemetry SDK (OTLP/HTTP traces + metrics) when OTEL_EXPORTER_OTLP_ENDPOINT is set
├── royalty-archive-sink.ts # Writes finished Royalty Game archives to ROYALTY_ARCHIVE_DIR (set via setSignalSink)
└── __tests__/          # vitest setup
test-bun/               # bun:test WS/room integration (run via `test:bun`)
load-test/              # Load generator: simulated tic-tac-toe players (`bun load` from the root)
```

The room WebSocket endpoint is mounted at `WS /ws/room/:slug`; lifecycle is delegated to `@projects/room-server/ws-upgrade`. The default export is `{ fetch, websocket }` — the contract `Bun.serve` expects when serving Hono + Bun WebSockets.

## Commands

| Command                           | Purpose                                         |
| --------------------------------- | ----------------------------------------------- |
| `bun --filter server dev`         | `bun run --hot src/index.ts`                    |
| `bun --filter server build`       | tsdown → `dist/index.js`                        |
| `bun --filter server compile`     | Single-file Bun binary (`server`) with bytecode |
| `bun --filter server start`       | Run built `dist/index.js`                       |
| `bun --filter server test`        | vitest (integration tests under `__tests__/`)   |
| `bun --filter server test:bun`    | `bun:test` WS/room integration (`test-bun/`)    |
| `bun --filter server check-types` | tsc                                             |

## Load testing

`bun load --help` (from the repo root) lists the options. Each table is two signed-up players who open a Room, play to the end (turns from `@projects/tic-tac-toe/room-turn`), and sometimes rematch, abandon, add a spectator, or send a move the server must refuse. They leave each Room when done. The report gives client-side round-trip latency and counts that should match the server's metrics in Grafana. The run exits 1 on any error or unexpected rejection.

```sh
bun obs:up
DATABASE_URL=file:/tmp/load.db bun --filter @projects/db db:init     # scratch DB with the schema
OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318 DATABASE_URL=file:/tmp/load.db bun --filter server dev
bun load --tables 50 --duration 60
```

- It signs up 2 real users per table, so point the server at a scratch database, not `local.db`.
- It refuses a non-localhost `--url` unless you pass `--allow-remote`.
- `--seed` repeats the same sequence of choices; timing still varies.

## Gotchas

- oRPC routers live in `packages/api/src/routers/`, not here. This app composes them.
- Env schema is `@projects/env/server` — add new server vars there.
- `import "./telemetry"` must stay the **first** import in `index.ts`: the metrics API has no proxy, so a meter fetched before the SDK registers is a no-op forever.
- The SIGTERM handler flushes telemetry and then calls `process.exit` — registering a SIGTERM listener disables the default exit, so don't drop that call.
- libsql client lives in `@projects/db`; this app composes it via `@projects/api` context.
- The realtime **Room** primitive is implemented in `@projects/room-server`. This app only wires the WS upgrade route (`/ws/room/:slug`) — add Room-actor-backed features there, not here.
