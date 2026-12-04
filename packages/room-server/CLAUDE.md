# packages/room-server

Server-authoritative **Room** runtime: the per-Room actor, its registry, member presence and persistence (drizzle/libsql), and the Bun WebSocket upgrade handler that `apps/server` mounts at `WS /ws/room/:slug`.

Domain terms and locked-in rules are defined in `apps/server/CONTEXT.md`. Protocol schemas come from `@projects/room-protocol`. See ADR-0007 (server-authoritative Room primitive).

## Layout

```
src/
├── room-actor.ts              # RoomActor: attach/detach, intent → reducer → event broadcast, caps, spectators
├── room-actor-persistence.ts  # Event log write, log + members load on first attach
├── room-step.ts               # Pure, shared with the rooms-worker: one reducer step (stepRoom), view/rejection/server envelopes, replayLog, the per-kind log cap (prunedPositions)
├── room-registry.ts           # Slug → actor lookup/creation (getOrCreateActorBySlug)
├── room-kinds.ts              # RoomKind → RoomKindModule: chat built in; the app registers game kinds at startup (registerRoomKinds); a Royalty Room also takes chat (hostedModule, also the rooms-worker's)
├── kind-dispatch.ts           # Pure: dispatchByKind — one module from a Room's kind plus companion kinds, routing each intent by its kind prefix
├── ws-upgrade.ts              # Bun WS upgrade + message routing into the actor
├── chat-kind.ts               # chatRoomKind: chat's reducer + intent policy (send budget, typing debounce)
├── chat-reducer.ts            # Reducer for the "chat" Room kind
├── driver-loop.ts             # One pending driver tick per Room; ScheduleFn (setTimeout or a test's manual scheduler)
├── room-metrics.ts            # OpenTelemetry instruments (connections, joins, intents, latency, events, games) labelled by Room kind
├── member-presence.ts         # Member rows, online/offline, slot allocation
├── auth-revalidate.ts         # Per-connection better-auth session re-check cache
├── actor-clock.ts             # Bridges the actor's injected `now` into Effect's Clock
├── send-rate-limit.ts         # Pure: per-Member rolling send budgets (rateLimitRejection), shared with the rooms-worker
├── debounce.ts                # Pure: a sender's debounced event (chat typing) at most once per window, shared with the rooms-worker
├── ttl.ts                     # 24h disconnect TTL + sweeper
├── slug.ts                    # Opaque 10-char Room slugs + one-retry insert (used by `@projects/api` room.create)
├── origin.ts                  # Pure: allowed-origin list parsing + WS handshake check, exact or one-label `*` (Bun server and rooms-worker)
├── types.ts                   # The Bun host's own shapes: RoomServerDb, Connection, AuthRevalidator (kind types are in room-protocol/room-kind)
└── _test-utils.ts, _room-actor-test-utils.ts,
    _metrics-test-utils.ts     # Temp-DB, actor and in-memory meter harnesses for tests
```

Actor tests are split by behaviour: `room-actor.<behaviour>.test.ts`. The game-kind ones (`royalty`, `tictactoe`, `disconnect-grace`, `metrics`, `signal-sink`) run the real modules from `@projects/royalty/room` and `@projects/tic-tac-toe/room`, which is why those two are devDependencies; nothing in `src/` outside tests imports a game.

## Subpath exports

`./types`, `./slug`, `./member-presence`, `./room-actor`, `./room-step`, `./send-rate-limit`, `./debounce`, `./room-kinds`, `./room-registry`, `./ttl`, `./origin`, `./ws-upgrade`. `chat-reducer.ts`, `kind-dispatch.ts` and `room-actor-persistence.ts` are internal (`unexported`): nothing outside the package imports them.

## Commands

| Command                                          | Purpose        |
| ------------------------------------------------ | -------------- |
| `bun --filter @projects/room-server dev`         | tsdown --watch |
| `bun --filter @projects/room-server build`       | tsdown         |
| `bun --filter @projects/room-server test`        | vitest run     |
| `bun --filter @projects/room-server check-types` | tsc --build    |

## Conventions

- **New Room kinds plug in as a `RoomKindModule`** (`@projects/room-protocol/room-kind`): a reducer (`RoomReducer`) plus only the rules the kind has — `driver`, `vacate`, `memberCap`, `hasOpenSeat` / `table` (rooms-worker Lobby), `seatHolders` (who holds a Seat, by its name: the rooms-worker's guest chat), `intentPolicy` (per-Member send budget, debounced event), `metrics` (instruments for its own `KindSignal`s). **Adding a game kind:** (1) add it to `ROOM_KINDS` and its payloads to `@projects/room-protocol` (with wire fixtures); (2) in the game's package, write the reducer under `src/room-kind/` and the module in `src/room.ts`, exported as `./room` (server-safe: no React or DOM imports reachable from it; follow `@projects/royalty/room`); (3) register it in `apps/server/src/index.ts` (`registerRoomKinds`) and, for guest Rooms, add it to `hosted` in `apps/rooms-worker/src/room-kinds.ts`. A Room of an unregistered kind throws on first use. This package never imports a game: chat (`chat-kind.ts`) is its only built-in kind. The actor and the Worker read nothing kind-specific beyond the module. The actor stays kind-agnostic; redaction of private payloads (e.g. Royalty hands) is the reducer's job: `view` builds each recipient's state event (sent on attach and after every change), `redact` strips server-only fields (the Royalty deal seed) from events before any client sees them.
- **Intents dispatch by kind.** `roomKindModule(kind)` hands the actor `dispatchByKind(module, companions)`: each intent goes to the reducer named by its prefix (`chat.send_message` → chat), and an intent of a kind the Room doesn't take is refused as `unknown_intent_kind` (a Chat Room refuses `royalty.*`). Royalty Rooms take chat as a companion (`TAKES_CHAT`), so signed-in Players chat over the socket they play on; chat's send budget and typing debounce apply there too. The Room's state is `{ own, companions }`; the view, driver, Seats, Member cap and metrics are the Room kind's own, and two kinds may not both set the same `intentPolicy` rule. The actor and `room-step.ts` are unchanged. `hostedModule(module)` is the same wrapping without the registry: the rooms-worker builds its kinds with it, so a guest Royalty Room takes chat too (the Worker lets only seated guests send it; see `apps/server/CONTEXT.md`).
- **Drivers feed a Room synthetic intents** (Royalty's bots) through the same reducer path, as `fromUserId: "system"`. They tick only while a connection is attached. Intents marked `systemOnlyIntent` in the protocol are rejected from connections (`system_only_intent`).
- **Royalty Rooms open in a lobby.** Nothing is dealt until someone sends `royalty.start`, so friends can take Seats first. A claim between Games takes a free bot Seat at once; mid-Game, or when every Seat is human, it queues the Player (cap `ROYALTY_QUEUE_CAP`, then `queue_full`), and the queue takes bot Seats at the next deal (nobody inherits a bot's hand). **Rotation** (`seatAtDeal` in `@projects/royalty/seat-occupancy`): with every Seat human, the last Game's Joker gives their Seat to the queue's front and goes to its back, unless it was their first Game in the Seat (`seatedAtGame`). It's recorded on the deal's durable `seat_changed` (`rotation`), and each viewer's Table shows it (`rotation`, `protectedGames`). A kind module may set `memberCap` (default `ROOM_MEMBER_CAP`, 4); Royalty sets `ROYALTY_MEMBER_CAP` (12) so signed-in Players can fill the queue. Member slots run 0 to that cap. A release hands the Seat to a bot at once. **Disconnect grace:** when a Member's last connection closes, the actor waits `VACATE_GRACE_MS` (30s, shared with the rooms-worker) and then sends the kind module's `vacate` intent as `system`, freeing their Seat or queue spot; reconnecting first cancels it. **Leaving the Room** (`room.leave`, WS or oRPC) frees it at once the same way and cancels any pending grace: a former Member never holds a Seat. The Game waits on an absent Player's turn during the grace. Kinds without `vacate` start no grace. **Tribute:** from Game 2 on, the deal after a finished Game opens its tribute (durable `tribute_started`, its seed server-only) instead of dealing: the King, then the Queen, ask (`royalty.tribute_ask`, public `tribute_asked` + `tribute_hit`/`tribute_miss`) and return as many cards as they received (`royalty.tribute_return`, `tribute_returned`, its cards server-only); bots ask and return at solo's pace. When both are done the King leads the next Game (`game_started`). A claim during the tribute queues.
- **Send budgets** (`intentPolicy.rateLimits`): each budget limits a set of intents per Member over a rolling window and names its rejection reason. Chat's (`rate_limit_send_message`, 5 per 10s) sits beside Royalty's game-action (`rate_limit_game_action`, 30 per 10s: claim, release, start, play, pass, close) and tribute (`rate_limit_tribute`, 10 per 10s) budgets; `dispatchByKind` merges them and throws if one intent lands in two. Both hosts check them with `rateLimitRejection` before the reducer, for connections' intents only: bot ticks and vacates never count.
- **Closing a Room.** A reducer may emit the durable host event `room.closed` (Royalty does for its host's `royalty.close_room`, refused `not_host` from anyone but `room.createdBy`). After broadcasting that step and every viewer's last view, both hosts close every connection (1000, `room_closed`) and refuse every later intent, chat included, with `room_closed`; `replayLog` reports `closed`, so a rebuilt Room stays closed. Clients stop reconnecting on `room.closed`. A closed Room no longer counts toward its Members' Membership cap (`isOpenRoom` in `member-presence.ts`, also used by `@projects/api` for `room.list` and the cap error's Memberships); the rooms-worker has no such cap.
- Reducer steps run under the actor's dispatch lock, so a driver tick and a Member intent never interleave.
- **One step, two hosts.** `room-step.ts` is the pure half of a step that the actor and the rooms-worker's Durable Object both run: `stepRoom` (reducer → positioned events + signals), `viewEnvelope` / `rejectionEnvelope` / `serverEvent`, `replayLog` (rebuild state and the next position from the stored log) and `prunedPositions` (which stored events to drop). Keep it free of I/O: the worker bundles it into workerd.
- **The event log is capped per kind.** After each write, each kind's events (by prefix: `royalty.*`, `chat.*`) keep their newest `EVENT_LOG_CAP` (500) on their own, so chat in a Royalty Room can't push out its Games' events (their tribute and session tally) and a long Game can't push out the chat. The host's `room.*` events (membership) count against the Room's own kind, so a Chat or tic-tac-toe Room is capped exactly as before; `room.closed` is never pruned, so a closed Room stays closed. Positions stay monotonic but skip where another kind's events were dropped. Both hosts run the same `prunedPositions`.
- Time is injected (`now: () => number`) everywhere; tests drive clocks, never sleep.
- Tests run against real temp libsql databases built from the `@projects/db` schema, not mocks.
- **Telemetry uses only `@opentelemetry/api`** (no-op until an app registers an SDK). The actor takes an optional `meter` dep; tests pass one from `_metrics-test-utils.ts` and read data points back. `observeActiveRooms()` registers the active-Rooms gauge; the app calls it once.
- **Game kinds report `signals`** (`GameSignal`: `game_started`, `game_finished` with outcome, moves, duration) in their reducer result; the actor turns them into the shared `room.games.*` metrics. Keep `outcome` a small fixed set: it is a metric label. Signals come from live intents only, never from `rehydrate`. Royalty also reports `royalty.*` signals (`RoyaltySignal`) for play analytics, diffed from its play log; hosts turn them into OTel metrics (Bun, through the kind module's `metrics` hook; plus any `setSignalSink` sink the app registers, e.g. `apps/server`'s archive writer) or Analytics Engine points and an R2 Game archive (rooms-worker).
- Tuning constants (`TTL_MS`, rate limits) are code constants, not runtime config.
- Effect v4 is used internally (sweeper, auth cache, actor locks). Exports stay Promise-based — run effects at the module edge. The actor's injected `now` is bridged into Effect as a `Clock`; Effect-level unit tests use `@effect/vitest` + `TestClock`.
