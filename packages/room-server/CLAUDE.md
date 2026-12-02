# packages/room-server

Server-authoritative **Room** runtime: the per-Room actor, its registry, member presence and persistence (drizzle/libsql), and the Bun WebSocket upgrade handler that `apps/server` mounts at `WS /ws/room/:slug`.

Domain terms and locked-in rules are defined in `apps/server/CONTEXT.md`. Protocol schemas come from `@projects/room-protocol`. See ADR-0007 (server-authoritative Room primitive).

## Layout

```
src/
├── room-actor.ts              # RoomActor: attach/detach, intent → reducer → event broadcast, caps, spectators
├── room-actor-persistence.ts  # Event log write/replay, rehydrate on first attach
├── room-registry.ts           # Slug → actor lookup/creation (getOrCreateActorBySlug)
├── ws-upgrade.ts              # Bun WS upgrade + message routing into the actor
├── chat-reducer.ts            # Reducer for the "chat" Room kind
├── member-presence.ts         # Member rows, online/offline, slot allocation
├── auth-revalidate.ts         # Per-connection better-auth session re-check cache
├── send-rate-limit.ts         # Per-Member rolling send budget
├── ttl.ts                     # 24h disconnect TTL + sweeper
├── slug.ts                    # Opaque 10-char Room slugs
├── types.ts                   # RoomServerDb, RoomReducer, Connection, etc.
└── _test-utils.ts, _room-actor-test-utils.ts   # Temp-DB and actor harnesses for tests
```

Actor tests are split by behaviour: `room-actor.<behaviour>.test.ts`.

## Subpath exports

`./types`, `./slug`, `./chat-reducer`, `./member-presence`, `./room-actor`, `./room-actor-persistence`, `./room-registry`, `./ttl`, `./ws-upgrade`.

## Commands

| Command                                          | Purpose        |
| ------------------------------------------------ | -------------- |
| `bun --filter @projects/room-server dev`         | tsdown --watch |
| `bun --filter @projects/room-server build`       | tsdown         |
| `bun --filter @projects/room-server test`        | vitest run     |
| `bun --filter @projects/room-server check-types` | tsc --build    |

## Conventions

- **New Room kinds plug in as reducers** (`RoomReducer` in `types.ts`), following `chat-reducer.ts`. The actor stays kind-agnostic; redaction of private payloads (e.g. Royalty hands) is the reducer's job.
- Time is injected (`now: () => number`) everywhere; tests drive clocks, never sleep.
- Tests run against real temp libsql databases built from the `@projects/db` schema, not mocks.
- Tuning constants (`TTL_MS`, rate limits) are code constants, not runtime config.
- Effect v4 is used internally (sweeper, auth cache, actor locks). Exports stay Promise-based — run effects at the module edge. The actor's injected `now` is bridged into Effect as a `Clock`; Effect-level unit tests use `@effect/vitest` + `TestClock`.
