# apps/rooms-worker

Cloudflare Worker that hosts realtime **Rooms** in Durable Objects, as signed-out **guests**. It is the Cloudflare twin of the Bun `RoomActor` (`@projects/room-server`): the same wire protocol (`@projects/room-protocol`) and the same per-kind reducers, but no database, no better-auth and no Member caps. One SQLite-backed Durable Object per Room slug, with WebSocket hibernation, fits the Workers Free plan.

Today it hosts the `tictactoe` kind. The web app uses it when `VITE_ROOM_HOST` is set (see `apps/web/src/components/tic-tac-toe/room-endpoint.ts`).

## Layout

```
src/
├── worker.ts        # Entry: routes `WS /ws/room/:slug` to that slug's RoomObject
├── room-object.ts   # RoomObject Durable Object: sockets, SQLite event log, rehydrate on wake
├── room-session.ts  # Pure: guest identity, one reducer step, view/rejection envelopes (unit-tested)
└── room-kinds.ts    # Room kinds this Worker hosts → their reducers
```

## Identity

The browser sends `?guest=<secret>` (a UUID it keeps in localStorage) and `?kind=` on the WebSocket handshake. The Worker publishes only `g-` + a SHA-256 prefix of the secret as the player id, so another player who sees your id can't play as you. With no secret the connection is a Spectator. The first guest to connect founds the Room: the `kind` and the creator (X in tic-tac-toe) are stored in the object's `meta` table.

## Commands

| Command                                 | Purpose                               |
| --------------------------------------- | ------------------------------------- |
| `bun --filter rooms-worker dev`         | `wrangler dev` on `:8787` (local DOs) |
| `bun --filter rooms-worker deploy`      | `wrangler deploy` (needs CF login)    |
| `bun --filter rooms-worker test`        | vitest (pure `room-session` only)     |
| `bun --filter rooms-worker check-types` | tsc                                   |

## Deploying

`.github/workflows/deploy-rooms-worker.yml` runs `wrangler deploy` after CI passes on `main`, using repo secrets `CLOUDFLARE_API_TOKEN` (Workers Scripts: Edit) and `CLOUDFLARE_ACCOUNT_ID`; it skips when they're unset. The GitHub Pages site (`apps/static`) finds it through the `VITE_ROOM_HOST` repo variable, e.g. `https://projects-rooms.<subdomain>.workers.dev`.

## Gotchas

- Durable events are written to SQLite **before** the in-memory state moves; the state is rebuilt from them in the constructor whenever the object wakes from hibernation.
- Workspace packages are bundled from their `dist/`, so run `bun build:packages` before `dev`.
- Adding a kind: register its reducer in `room-kinds.ts`. Royalty also needs its bot driver moved onto Durable Object alarms (`setTimeout` dies on hibernation).
- Only `room-session.ts` has unit tests. `room-object.ts` was checked by hand against `wrangler dev`; `@cloudflare/vitest-pool-workers` is the route to automate that.
