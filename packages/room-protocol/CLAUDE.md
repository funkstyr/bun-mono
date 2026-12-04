# packages/room-protocol

Wire protocol for realtime **Rooms**: arktype schemas for the intent/event envelopes, per-kind payloads, and shared limits. Pure, with no I/O, so both `@projects/room-server` and web clients import it.

Domain terms (Room, Member, Spectator, Intent, Event, durable/transient lanes) are defined in `apps/server/CONTEXT.md`.

## Layout

```
src/
├── envelope.ts        # intentEnvelope (client → server) / eventEnvelope (server → clients)
├── kinds.ts           # Registry of every intent/event kind: decodeIntent, decodeEvent, parseKnownEvent, durable flag, spectator visibility
├── chat.ts            # chat.* payloads (send_message, message_sent, typing)
├── member-events.ts   # member_joined / left / online / offline / renamed payloads
├── room-intents.ts    # Room-level intents (leave) and host events (room.closed, room.next)
├── royalty.ts         # royalty.* payloads (Player intents incl. tribute_ask/return, bot_tick, vacate, game_started/ended, hand_played, passed, seat_changed, tribute_started/asked/hit/miss/returned, state_snapshot Table)
├── tictactoe.ts       # tictactoe.* payloads (move, rematch, moved, game_started, state_snapshot board)
├── system.ts          # room_snapshot, intent_rejected, RoomMember
├── room-kind.ts       # ROOM_KINDS / RoomKind and the kind ↔ host contract: RoomReducer, RoomDriver, signals, RoomKindModule (types only)
├── limits.ts          # MEMBERSHIP_CAP, send rate-limit constants (shared with UI copy)
├── features.ts        # Feature flags flipped in code and shipped with a deploy: GUEST_ROOM_CHAT (chat in guest Royalty Rooms)
└── wire-fixtures.test.ts # Every frame in fixtures/ still decodes; every kind has one

fixtures/
├── intents/           # <kind>.<variant>.json — one client → server frame each
└── events/            # <kind>.<variant>.json — one server → client frame each
```

Each module has a co-located `*.test.ts`.

## Subpath exports

`./envelope`, `./chat`, `./system`, `./member-events`, `./room-intents`, `./royalty`, `./tictactoe`, `./limits`, `./features`, `./kinds`, `./room-kind`.

## Commands

| Command                                            | Purpose        |
| -------------------------------------------------- | -------------- |
| `bun --filter @projects/room-protocol dev`         | tsdown --watch |
| `bun --filter @projects/room-protocol build`       | tsdown         |
| `bun --filter @projects/room-protocol test`        | vitest run     |
| `bun --filter @projects/room-protocol check-types` | tsc --build    |

## Conventions

- **Adding a kind** means adding its payload schema to the feature module and registering it in `kinds.ts`, including whether it is durable, whether Spectators receive it and (for intents) whether it is `systemOnlyIntent`. An unregistered kind fails `decodeIntent`.
- **One schema per kind, no union.** Each `intentSchemas` / `eventSchemas` entry is its kind's full-envelope Type, and there is no runtime union of all kinds (`KnownIntent` / `KnownEvent` are types only). The apps precompile these (ADR 0013), so write each as a plain definition from static values: no wrappers or helpers that build Types at runtime.
- **`room-kind.ts` is the one spelling of `RoomKind`** (`ROOM_KINDS`): `@projects/db`'s `room.kind` column and the create-Room API take it from here. It also holds the contract a Room kind implements for the hosts (`RoomKindModule`: reducer, optional driver, `vacate`, `memberCap`, `hasOpenSeat`, `table`, `intentPolicy`, `metrics`). It's types only (plus the kind list) so game packages can implement it without depending on a host; `@opentelemetry/api` is a type-only dependency for the `metrics` hook.
- Intents carry no authoritative facts (`id`, `ts`, `from`); the server assigns them on the event.
- Limits that the UI quotes live in `limits.ts`, so client copy and server enforcement can't drift.
- **Wire fixtures are append-only.** Old frames keep arriving: deployed clients and the rooms-worker update separately, and the rooms-worker replays its stored event log on every load. `fixtures/` holds one frame per file, named `<kind>.<variant>.json`; `wire-fixtures.test.ts` decodes every one and fails if a registered kind has none. When a message changes, keep every existing file (a `.current` file simply becomes one of the old shapes) and add one for the new shape, named for what it adds (e.g. `royalty.seat_changed.with-rotation.json`). Never edit or delete a fixture to make a schema change pass: make the new field optional instead. A new kind needs its fixture in the same change.
