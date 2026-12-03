# packages/room-server

Server-authoritative **Room** runtime: the per-Room actor, its registry, member presence and persistence (drizzle/libsql), and the Bun WebSocket upgrade handler that `apps/server` mounts at `WS /ws/room/:slug`.

Domain terms and locked-in rules are defined in `apps/server/CONTEXT.md`. Protocol schemas come from `@projects/room-protocol`. See ADR-0007 (server-authoritative Room primitive).

## Layout

```
src/
├── room-actor.ts              # RoomActor: attach/detach, intent → reducer → event broadcast, caps, spectators
├── room-actor-persistence.ts  # Event log write, log + members load on first attach
├── room-step.ts               # Pure, shared with the rooms-worker: one reducer step (stepRoom), view/rejection/server envelopes, replayLog
├── room-registry.ts           # Slug → actor lookup/creation (getOrCreateActorBySlug)
├── room-kinds.ts              # RoomKind → RoomKindModule: the one registry both hosts read
├── ws-upgrade.ts              # Bun WS upgrade + message routing into the actor
├── chat-kind.ts               # chatRoomKind: chat's reducer + intent policy (send budget, typing debounce)
├── chat-reducer.ts            # Reducer for the "chat" Room kind
├── royalty-kind.ts            # royaltyRoomKind: reducer, bot driver, vacate, Member cap, open-seat and table rules, metrics hook
├── tictactoe-kind.ts          # tictactoeRoomKind: reducer + open-seat rule
├── royalty-reducer.ts         # Reducer for the "royalty" Room kind: intent dispatch, deal, replay, seed redaction
├── royalty-types.ts           # Royalty intents/events/state + eventBase
├── royalty-play-log.ts        # The current Game as it happened (dealt seating, moves, vacates): one fold for live steps and rehydrate
├── royalty-archive.ts         # GameArchive: one finished Game (seed, seating, every move, vacates, titles) + its arktype validator
├── royalty-signals.ts         # RoyaltySignal + royaltySignals(before, after): seat dealt, human moves, vacates, seat results, Game archive; isRoyaltySignal
├── royalty-moves.ts           # Bot and Player moves through the engine (Seat from the sender, never the wire)
├── royalty-seating.ts         # Lobby start, Seat claim/release/vacate, queued Players seated at the deal
├── royalty-table.ts           # Per-recipient Royalty Table (royalty.state_snapshot payload)
├── tictactoe-reducer.ts       # Reducer for the "tictactoe" Room kind: wraps @projects/tic-tac-toe/engine; X = creator, first other mover claims O; rematch swaps sides
├── bot-driver.ts              # RoomDriver choosing Royalty bot ticks at solo pace
├── driver-loop.ts             # One pending driver tick per Room; ScheduleFn (setTimeout or a test's manual scheduler)
├── room-metrics.ts            # OpenTelemetry instruments (connections, joins, intents, latency, events, games) labelled by Room kind
├── royalty-metrics.ts         # OTel instruments for Royalty play (moves, decision time, seat results, dealt/vacated Seats)
├── member-presence.ts         # Member rows, online/offline, slot allocation
├── auth-revalidate.ts         # Per-connection better-auth session re-check cache
├── actor-clock.ts             # Bridges the actor's injected `now` into Effect's Clock
├── send-rate-limit.ts         # Per-Member rolling send budget
├── ttl.ts                     # 24h disconnect TTL + sweeper
├── slug.ts                    # Opaque 10-char Room slugs + one-retry insert (used by `@projects/api` room.create)
├── origin.ts                  # Pure: allowed-origin list parsing + exact-match WS handshake check (Bun server and rooms-worker)
├── types.ts                   # The Bun host's own shapes: RoomServerDb, Connection, AuthRevalidator (kind types are in room-protocol/room-kind)
└── _test-utils.ts, _room-actor-test-utils.ts,
    _metrics-test-utils.ts,
    _royalty-test-utils.ts     # Temp-DB, actor, in-memory meter and hand-driven Royalty table harnesses for tests
```

Actor tests are split by behaviour: `room-actor.<behaviour>.test.ts`.

## Subpath exports

`./types`, `./slug`, `./tictactoe-reducer`, `./royalty-reducer`, `./royalty-archive`, `./bot-driver`, `./member-presence`, `./room-actor`, `./room-step`, `./room-kinds`, `./royalty-signals`, `./room-registry`, `./ttl`, `./origin`, `./ws-upgrade`. `chat-reducer.ts` and `room-actor-persistence.ts` are internal (`unexported`): nothing outside the package imports them.

## Commands

| Command                                          | Purpose        |
| ------------------------------------------------ | -------------- |
| `bun --filter @projects/room-server dev`         | tsdown --watch |
| `bun --filter @projects/room-server build`       | tsdown         |
| `bun --filter @projects/room-server test`        | vitest run     |
| `bun --filter @projects/room-server check-types` | tsc --build    |

## Conventions

- **New Room kinds plug in as a `RoomKindModule`** (`@projects/room-protocol/room-kind`): a reducer (`RoomReducer`) plus only the rules the kind has — `driver`, `vacate`, `memberCap`, `hasOpenSeat` / `table` (rooms-worker Lobby), `intentPolicy` (per-Member send budget, debounced event), `metrics` (instruments for its own `KindSignal`s). Adding a kind: add it to `ROOM_KINDS` and its payloads to the protocol, write `<kind>-kind.ts` following `chat-kind.ts` / `royalty-kind.ts`, and add it to `room-kinds.ts` (typed by `RoomKind`, so a missing module fails to compile); the rooms-worker hosts it once it's in that Worker's `HOSTED` list. The actor and the Worker read nothing kind-specific beyond the module. The actor stays kind-agnostic; redaction of private payloads (e.g. Royalty hands) is the reducer's job: `view` builds each recipient's state event (sent on attach and after every change), `redact` strips server-only fields (the Royalty deal seed) from events before any client sees them.
- **Drivers feed a Room synthetic intents** (Royalty's bots) through the same reducer path, as `fromUserId: "system"`. They tick only while a connection is attached. Intents marked `systemOnlyIntent` in the protocol are rejected from connections (`system_only_intent`).
- **Royalty Rooms open in a lobby.** Nothing is dealt until someone sends `royalty.start`, so friends can take Seats first. A claim between Games takes a free bot Seat at once; mid-Game, or when every Seat is human, it queues the Player (cap `ROYALTY_QUEUE_CAP`, then `queue_full`), and the queue takes bot Seats at the next deal (nobody inherits a bot's hand). **Rotation** (`seatAtDeal` in `@projects/royalty/seat-occupancy`): with every Seat human, the last Game's Joker gives their Seat to the queue's front and goes to its back, unless it was their first Game in the Seat (`seatedAtGame`). It's recorded on the deal's durable `seat_changed` (`rotation`), and each viewer's Table shows it (`rotation`, `protectedGames`). A kind module may set `memberCap` (default `ROOM_MEMBER_CAP`, 4); Royalty sets `ROYALTY_MEMBER_CAP` (12) so signed-in Players can fill the queue. Member slots run 0 to that cap. A release hands the Seat to a bot at once. **Disconnect grace:** when a Member's last connection closes, the actor waits `VACATE_GRACE_MS` (30s, shared with the rooms-worker) and then sends the kind module's `vacate` intent as `system`, freeing their Seat or queue spot; reconnecting first cancels it. **Leaving the Room** (`room.leave`, WS or oRPC) frees it at once the same way and cancels any pending grace: a former Member never holds a Seat. The Game waits on an absent Player's turn during the grace. Kinds without `vacate` start no grace. Tribute is skipped in Rooms for now (#55): the King simply leads the next Game.
- Reducer steps run under the actor's dispatch lock, so a driver tick and a Member intent never interleave.
- **One step, two hosts.** `room-step.ts` is the pure half of a step that the actor and the rooms-worker's Durable Object both run: `stepRoom` (reducer → positioned events + signals), `viewEnvelope` / `rejectionEnvelope` / `serverEvent`, and `replayLog` (rebuild state and the next position from the stored log). Keep it free of I/O: the worker bundles it into workerd.
- Time is injected (`now: () => number`) everywhere; tests drive clocks, never sleep.
- Tests run against real temp libsql databases built from the `@projects/db` schema, not mocks.
- **Telemetry uses only `@opentelemetry/api`** (no-op until an app registers an SDK). The actor takes an optional `meter` dep; tests pass one from `_metrics-test-utils.ts` and read data points back. `observeActiveRooms()` registers the active-Rooms gauge; the app calls it once.
- **Game kinds report `signals`** (`GameSignal`: `game_started`, `game_finished` with outcome, moves, duration) in their reducer result; the actor turns them into the shared `room.games.*` metrics. Keep `outcome` a small fixed set: it is a metric label. Signals come from live intents only, never from `rehydrate`. Royalty also reports `royalty.*` signals (`RoyaltySignal`) for play analytics, diffed from its play log; hosts turn them into OTel metrics (Bun, through the kind module's `metrics` hook; plus any `setSignalSink` sink the app registers, e.g. `apps/server`'s archive writer) or Analytics Engine points and an R2 Game archive (rooms-worker).
- Tuning constants (`TTL_MS`, rate limits) are code constants, not runtime config.
- Effect v4 is used internally (sweeper, auth cache, actor locks). Exports stay Promise-based — run effects at the module edge. The actor's injected `now` is bridged into Effect as a `Clock`; Effect-level unit tests use `@effect/vitest` + `TestClock`.
