# Context Map

This repo runs in **multi-context** mode. Each context owns its glossary and rules in its own `CONTEXT.md`, co-located with the code it describes. The `grill-with-docs` and `improve-codebase-architecture` skills detect this map and route to the right context.

## Contexts

- [Royalty](./packages/royalty/CONTEXT.md) — four-player shedding card game (engine, bots, tribute, UI). Single-player runs entirely in the browser from `packages/royalty/`; multiplayer Royalty is a Room kind (reducer in `packages/room-server`).
- [Idle RPG](./packages/idle-rpg/CONTEXT.md) — single-player idle skilling game (Mining, Smithing, Fishing, Cooking, Woodcutting). **In progress**: playable in the browser from `packages/idle-rpg/`, saved local-first on TanStack DB (ADR-0008); server sync is not built yet.
- [Realtime rooms](./apps/server/CONTEXT.md) — the generic **Room** primitive: server-authoritative actors with per-kind reducers (`chat`, `tictactoe`, `royalty`). Built. Signed-in Members play on the Bun `RoomActor` (`packages/room-server`, mounted by `apps/server`, ADR-0007); signed-out guests play `tictactoe` and `royalty` on Cloudflare Durable Objects in `apps/rooms-worker` (ADR-0010).

## Relationships

- **Royalty → Realtime rooms**: Royalty multiplayer is a Room kind. A Royalty Player is either a bot or a Room participant who holds a Seat (a **Member** on the Bun server, a guest on the rooms-worker).
- **Realtime rooms → auth**: Members are identified by `userId` from `@projects/auth`. Spectator connections are anonymous. Guests on the rooms-worker use no auth: a browser-held secret, hashed to a `g-` id.

## System-wide decisions

Cross-context architectural decisions live in [`docs/adr/`](./docs/adr/). Context-scoped decisions (if any emerge) sit in `<context>/docs/adr/` alongside the context file.

## Conventions

- A term defined in a context's glossary must be used exactly there. Other contexts link to it as `[[context]] **Term**`, for example `[[royalty]] **Rotation**` (see **Cross-context links** in `.claude/skills/grill-with-docs/CONTEXT-FORMAT.md`).
- Forward-looking context files are allowed but must say so explicitly at the top.
- A new context appears when a body of domain language outgrows the existing contexts and has a natural code home. Add it to this map when you create it.
