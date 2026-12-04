# apps/server

Hono + oRPC API server on Bun. Wires up `@projects/api` routers, `@projects/auth`, and the room WebSocket route.

## Layout

```
src/
├── index.ts            # Hono app entry — composes oRPC, auth, room WS upgrade
├── telemetry.ts        # OpenTelemetry SDK (OTLP/HTTP traces + metrics) when OTEL_EXPORTER_OTLP_ENDPOINT is set
├── royalty-archive-sink.ts # Writes finished Royalty Game archives to ROYALTY_ARCHIVE_DIR (set via setSignalSink)
└── __tests__/          # vitest setup
test-bun/               # bun:test WS/room and account integration (run via `test:bun`)
load-test/              # Load generator: simulated tic-tac-toe or Royalty players (`bun load` from the root)
```

The room WebSocket endpoint is mounted at `WS /ws/room/:slug`; lifecycle is delegated to `@projects/room-server/ws-upgrade`. Before any auth or Room lookup, the route refuses (403) a handshake whose `Origin` isn't `CORS_ORIGIN`'s origin (`cors()` doesn't cover WS upgrades, and the upgrade authenticates by cookie). Non-browser clients (tests, `bun load`) must send that `Origin` header. The default export is `{ fetch, websocket }` — the contract `Bun.serve` expects when serving Hono + Bun WebSockets.

## Commands

| Command                           | Purpose                                              |
| --------------------------------- | ---------------------------------------------------- |
| `bun --filter server dev`         | `bun run --hot src/index.ts`                         |
| `bun --filter server build`       | tsdown → `dist/index.js`                             |
| `bun --filter server compile`     | Single-file Bun binary (`server`) with bytecode      |
| `bun --filter server start`       | Run built `dist/index.js`                            |
| `bun --filter server test`        | vitest (integration tests under `__tests__/`)        |
| `bun --filter server test:bun`    | `bun:test` WS/room/account integration (`test-bun/`) |
| `bun --filter server check-types` | tsc                                                  |

## Load testing

`bun load --help` (from the repo root) lists the options. `--kind tictactoe` (the default): each table is two signed-up players who open a Room, play to the end (turns from `@projects/tic-tac-toe/room-turn`), and sometimes rematch, abandon, add a spectator, or send a move the server must refuse. They leave each Room when done. The report gives client-side round-trip latency and counts that should match the server's metrics in Grafana. The run exits 1 on any error or unexpected rejection.

`--kind royalty`: each table is 1-4 signed-up players (`--humans`) in one Royalty Room, with bots in the other Seats, playing Game after Game. Each person plays easy or hard bot logic from only their own Table snapshot (`royalty-view.ts`), so nobody sees another hand. They sometimes leave a Game midway and queue for the next (`--leave`), send a move the server must refuse (`--illegal`), or get a spectator. Royalty doesn't reply to accepted intents, so an intent counts as accepted when the sender's next Table shows it. Two presets: `--profile stress` (50 four-person tables, 50ms think: capacity and latency) and `--profile realistic` (10 tables of 1-3 people, 4s think, 300s: believable trends for the Royalty dashboard). Any flag overrides a preset. Set `ROYALTY_ARCHIVE_DIR` on the server to also collect Game archives for `bun analytics:royalty-games`.

```sh
bun obs:up
DATABASE_URL=file:/tmp/load.db bun --filter @projects/db db:init     # scratch DB with the schema
OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318 DATABASE_URL=file:/tmp/load.db bun --filter server dev
bun load --tables 50 --duration 60
bun load --kind royalty --profile realistic
```

- It signs up real users (2 per tic-tac-toe table, 1-4 per Royalty table), so point the server at a scratch database, not `local.db`.
- It refuses a non-localhost `--url` unless you pass `--allow-remote`.
- `--seed` repeats the same sequence of choices; timing still varies.

## Gotchas

- oRPC routers live in `packages/api/src/routers/`, not here. This app composes them.
- Env schema is `@projects/env/server` — add new server vars there.
- `import "./telemetry"` must stay the **first** import in `index.ts`: the metrics API has no proxy, so a meter fetched before the SDK registers is a no-op forever.
- The SIGTERM/SIGINT handler stops the TTL sweeper, closes every Room socket (1001) and waits for each Member to be recorded offline (`closeAllRoomConnections`), flushes telemetry, then calls `process.exit` — registering a signal listener disables the default exit, so don't drop that call. Without the Room close, Members connected at shutdown keep `last_seen_at = null` and are never TTL-swept.
- `test:bun` runs `bun test --isolate`: each `test-bun/` file sets `DATABASE_URL` and imports `../src/index`, which opens the libsql client at module load. Without isolation every file after the first reuses the first file's cached server and DB, and a setup that times out can leave an import in flight that opens the next file's DB. Each file's `beforeAll` takes `SETUP_TIMEOUT_MS` (30 s): migrations plus a cold import of the server can pass bun's 5 s default on a loaded CI runner.
- libsql client lives in `@projects/db`; this app composes it via `@projects/api` context.
- The realtime **Room** primitive is implemented in `@projects/room-server`. This app only wires the WS upgrade route (`/ws/room/:slug`) and registers the game Room kinds (`registerRoomKinds` in `index.ts`) — add Room-actor-backed features there, not here.
