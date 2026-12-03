# packages/room-protocol

Wire protocol for realtime **Rooms**: arktype schemas for the intent/event envelopes, per-kind payloads, and shared limits. Pure, with no I/O, so both `@projects/room-server` and web clients import it.

Domain terms (Room, Member, Spectator, Intent, Event, durable/transient lanes) are defined in `apps/server/CONTEXT.md`.

## Layout

```
src/
├── envelope.ts        # intentEnvelope (client → server) / eventEnvelope (server → clients)
├── kinds.ts           # Registry of every intent/event kind: decodeIntent, decodeEvent, parseKnownEvent, durable flag, spectator visibility
├── chat.ts            # chat.* payloads (send_message, message_sent, typing)
├── member-events.ts   # member_joined / left / online / offline payloads
├── room-intents.ts    # Room-level intents (leave)
├── royalty.ts         # royalty.* payloads (Player intents, bot_tick, vacate, game_started/ended, hand_played, passed, seat_changed, state_snapshot Table)
├── tictactoe.ts       # tictactoe.* payloads (move, rematch, moved, game_started, state_snapshot board)
├── system.ts          # room_snapshot, intent_rejected, RoomMember
└── limits.ts          # MEMBERSHIP_CAP, send rate-limit constants (shared with UI copy)
```

Each module has a co-located `*.test.ts`.

## Subpath exports

`./envelope`, `./chat`, `./system`, `./member-events`, `./room-intents`, `./royalty`, `./tictactoe`, `./limits`, `./kinds`.

## Commands

| Command                                            | Purpose        |
| -------------------------------------------------- | -------------- |
| `bun --filter @projects/room-protocol dev`         | tsdown --watch |
| `bun --filter @projects/room-protocol build`       | tsdown         |
| `bun --filter @projects/room-protocol test`        | vitest run     |
| `bun --filter @projects/room-protocol check-types` | tsc --build    |

## Conventions

- **Adding a kind** means adding its payload schema to the feature module and registering it in `kinds.ts`, including whether it is durable, whether Spectators receive it and (for intents) whether it is `systemOnlyIntent`. An unregistered kind fails `decodeIntent`.
- **Kind schemas are lazy.** Each `intentSchemas` / `eventSchemas` entry is wrapped in `lazy(() => …)` and built on first decode, and there is no runtime union of all kinds (`KnownIntent` / `KnownEvent` are types only). This keeps import cheap for the Cloudflare rooms-worker, whose startup CPU is capped; wrap new kinds the same way. Because schemas are then built inside a request, Cloudflare Workers consumers must run arktype jitless (see `apps/rooms-worker/src/arktype-config.ts`).
- Intents carry no authoritative facts (`id`, `ts`, `from`); the server assigns them on the event.
- Limits that the UI quotes live in `limits.ts`, so client copy and server enforcement can't drift.
