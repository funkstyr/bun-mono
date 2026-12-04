---
status: accepted
---

# Guest Rooms on Cloudflare Workers + Durable Objects, beside the Bun RoomActor

Signed-out **guests** play Rooms on a Cloudflare Worker, `apps/rooms-worker`, with one SQLite-backed Durable Object per Room slug (`RoomObject`) and one for the Lobby (`LobbyObject`). Signed-in Members keep playing on the Bun `RoomActor` in `apps/server` (ADR-0007). The Worker hosts the `tictactoe` and `royalty` kinds; `chat` stays Bun-only. _(Amended 2026-12-04, #192: the `chat` Room kind still does, but a guest Royalty Room takes chat as a companion kind, as on the Bun server, and only a guest holding a Seat may send it; see `apps/server/CONTEXT.md`.)_ Both hosts speak the same wire protocol (`@projects/room-protocol`) and run the same per-kind reducers from `@projects/room-server`, so a kind's rules live in one place. A build chooses its host with `VITE_ROOM_HOST`: when set, the client connects to the Worker as a guest (`apps/web/src/components/rooms/room-endpoint.ts`); otherwise it connects to the Bun server with a session. The GitHub Pages site (`apps/static`) always uses the Worker and has no online play without it.

This partially supersedes ADR-0007, which rejected Workers + Durable Objects as the Room runtime. ADR-0007 still holds for signed-in Rooms: the Bun actor, SQLite persistence and better-auth Members.

## Why

- **The static site has no server.** `apps/static` is a GitHub Pages build with no auth, oRPC or database (ADR-0006), so online play there needs a Room host that isn't `apps/server`. The rooms-worker arrived in the same change set as online tic-tac-toe on the Pages site (#85, #86).
- **It fits the Workers Free plan.** One SQLite-backed Durable Object per Room with WebSocket hibernation runs on the Free plan (`apps/rooms-worker/CLAUDE.md`).
- **Guests sidestep ADR-0007's main objection.** ADR-0007 rejected Workers + DO because the Room would have to call back to the Bun server for every membership and auth lookup. Guest Rooms have no database, no better-auth and no Member caps: a guest is identified by a browser-held secret, hashed to a `g-` player id, so the Worker never calls the Bun server.

Why this host was chosen over others (another PaaS, a hosted Bun server) is not recorded.

## Consequences

- **Two Room hosts.** A kind that guests can play is registered in both `packages/room-server/src/room-registry.ts` and `apps/rooms-worker/src/room-kinds.ts`. Reducers must stay runtime-portable: no Bun or Node APIs, and timers go through the Durable Object's single alarm, never `setTimeout`.
- **Arktype runs jitless in the Worker** (`arktype-config.ts`), and startup CPU is capped by Cloudflare (deploy error `10021`), so `@projects/room-protocol` builds kind schemas lazily.
- **Discovery is guest-only for now.** Visibility, the Lobby and Quick match exist only on the rooms-worker.
- **Observability splits by host.** The Bun server emits OTel metrics (ADR-0009). The Worker writes Workers Logs, Royalty play points to Analytics Engine, and Game archives to R2.
- **Deploys are separate.** `.github/workflows/deploy-rooms-worker.yml` runs `wrangler deploy` after CI passes on `main`, and the Pages build finds the Worker through the `VITE_ROOM_HOST` repo variable.
