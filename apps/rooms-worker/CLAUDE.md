# apps/rooms-worker

Cloudflare Worker that hosts realtime **Rooms** in Durable Objects, as signed-out **guests**. It is the Cloudflare twin of the Bun `RoomActor` (`@projects/room-server`): the same wire protocol (`@projects/room-protocol`) and the same per-kind reducers, but no database, no better-auth and no Member caps. One SQLite-backed Durable Object per Room slug, with WebSocket hibernation, fits the Workers Free plan.

It hosts the `tictactoe` and `royalty` kinds. The web app uses it when `VITE_ROOM_HOST` is set (see `apps/web/src/components/rooms/room-endpoint.ts`); the static site always does (`apps/static/src/components/rooms/guest-rooms.ts`).

## Layout

```
src/
├── worker.ts        # Entry: checks Origin, routes `WS /ws/room/:slug` to its RoomObject and `GET /lobby[/quick]` to the Lobby
├── routes.ts        # Pure: Room slug from a `/ws/room/:slug` path, the Lobby path
├── arktype-config.ts # Puts arktype in jitless mode; must stay worker.ts's first import
├── origin.ts        # Pure: ALLOWED_ORIGINS parsing + exact-match check (unit-tested)
├── room-object.ts   # RoomObject Durable Object: sockets, reducer steps, the one alarm (driver ticks, vacates, Listing refresh)
├── room-store.ts    # The object's SQLite tables: meta (founding facts, listing, driver_at, refresh_at), event log, vacate
├── room-loader.ts   # Founds a Room, or rebuilds it from its stored events on wake
├── room-listing.ts  # Keeps the Room's Lobby Listing in step (list/delist on change, refresh while listed)
├── room-timers.ts   # Pure: which timer the one alarm wakes for, what's due, VACATE_GRACE_MS (unit-tested)
├── lobby-object.ts  # LobbyObject Durable Object (one, named "lobby"): Listings in SQLite, RPC list/delist/open, prune alarm
├── lobby-directory.ts # Pure: the Lobby's rules — list, delist, open oldest first, TTL, prune, cap, quick match (unit-tested)
├── room-session.ts  # Pure: guest identity, one reducer step (events + game signals), view/rejection envelopes, listing status + lobbyCall (unit-tested)
├── log.ts           # logEvent: one structured Workers Logs object per line (room_founded, guest_attached/detached, seat_vacated, Lobby and analytics failures)
├── analytics-writer.ts # Royalty play signals → Analytics Engine data points (`royalty_play`) and Game archives → R2 (unit-tested)
└── room-kinds.ts    # Room kinds this Worker hosts → reducer, open-seat rule, optional driver and vacate intent

scripts/             # Local CLIs (Bun), unit-tested in the `unit` project
├── cloudflare-env.ts  # CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_API_TOKEN for the analytics CLIs
├── royalty-queries.ts # Royalty play KPIs as Analytics Engine SQL over `royalty_play` (same set as Grafana's royalty.json)
├── royalty-analytics.ts # `bun analytics:royalty [--days 7] [--kpi name]`: runs the KPI queries, prints tables
├── archive-days.ts    # Pure: the `YYYY/MM/DD` archive folders between two dates
├── archive-summary.ts # Pure: summarizeArchives — moves, pass rate, Hand types and titles per occupant (human, bot:<strategy>)
├── royalty-games.ts   # `bun analytics:royalty-games [--dir] [--from] [--to]`: summarizes Game archives in a folder
└── tsconfig.json      # Bun types for scripts/

test/
├── harness.ts       # Starts the Worker in workerd; guest sockets, Lobby reads, `eventually`
├── tsconfig.json    # Node + Bun types for the tests (src/ has Workers types)
├── lobby.runtime.test.ts       # Listings, seat fill, delisting, an older Lobby's columns
├── quick-match.runtime.test.ts # Quick match stops at four human Seats
└── room.runtime.test.ts        # A Room rebuilds from its event log after eviction
```

## Allowed origins

`worker.ts` refuses (403) any handshake whose `Origin` isn't listed in the `ALLOWED_ORIGINS` var, before touching a Durable Object. Production's list is in `wrangler.jsonc` (`https://funkstyr.me` and `http://funkstyr.me`, since the Pages site doesn't enforce HTTPS); `bun --filter rooms-worker dev` overrides it with the local Vite origins (`:3001` web, `:5173` static dev, `:4173` static preview). Adding a site or port means adding its exact origin. It stops other websites using the Worker, not a determined non-browser client.

## Lobby

A guest founding a Room may send `?visibility=public`; it is read only on that founding handshake and stored in `meta` (with the slug). A public tic-tac-toe Room is listed in the `LobbyObject` over RPC only while it is waiting for a player: its creator is connected, no other guest is, and the kind's `hasOpenSeat` says the seat is free. A kind with Seats and a queue reports its `fill` (`{ humanSeats, queued }`); a public Royalty table stays listed while any guest is connected and its queue is under `ROYALTY_QUEUE_CAP`, and its Listing carries the fill (`listingStatus` in `room-session.ts`; Spectators don't count). RoomObject recomputes this from `getWebSockets()` attachments on connect, on close/error and after every move, and calls `list` / `delist` only when what the Lobby shows changes (`lobbyCall`: the status, or a listed table's fill); the last told state is stored in `meta` (`listing`, `listing_seats`, `listing_queued`) so a Room waking from hibernation doesn't repeat itself. Quick match skips tables with four human Seats. The Lobby's `listing` table gained nullable `human_seats` / `queued` columns, added on first load of an older Lobby. A failed Lobby call is logged and never stops play.

Listings expire: one not confirmed within `LISTING_TTL_MS` (10 min) is hidden from `GET /lobby`, and the Lobby's alarm deletes it (the alarm rearms only while Listings exist). A listed Room keeps its Listing alive with its own alarm every `LISTING_REFRESH_MS` (1 min), re-checking that it is still waiting first, so a Room that crashes or loses a Lobby call drops off within the TTL. The Lobby holds at most `MAX_LISTINGS` (500) live Listings; past that, new Rooms are refused (logged as `lobby_full`, retried on the next refresh) and existing ones stay. The rules and constants are in `lobby-directory.ts`. `GET /lobby?kind=` (`tictactoe` or `royalty`) returns `{ rooms: [{ slug, kind, waitingSince, humanSeats?, queued? }] }`, oldest first (the counts only for Royalty), and `GET /lobby/quick?kind=` returns `{ room }`: the one a Quick match joins (the longest-waiting live Listing with a free Seat, or `null`). Both sit behind the same Origin check plus CORS for the asking origin. Domain terms (Visibility, Lobby, Listing) are in `apps/server/CONTEXT.md`.

## Identity

The browser sends `?guest=<secret>` (a UUID it keeps in localStorage) and `?kind=` on the WebSocket handshake. The Worker publishes only `g-` + a SHA-256 prefix of the secret as the player id, so another player who sees your id can't play as you. With no secret the connection is a Spectator. The first guest to connect founds the Room: the `kind` and the creator (X in tic-tac-toe) are stored in the object's `meta` table.

## Timers (Royalty's bots, gone guests, Listing refresh)

A Durable Object has one alarm, so it serves every timer. The bot driver's next tick is stored as `driver_at` in `meta`, a listed Room's next Listing refresh as `refresh_at`; each closed-for-good guest gets a `vacate` row due `VACATE_GRACE_MS` (30s) later, cancelled if they reconnect. The alarm is set for the earliest of these; on waking, due vacates run first (a system `royalty.vacate` gives the Seat back to a bot), then the driver tick, then the Listing re-check and refresh. The driver tick is recomputed from the current state when it fires (any state change reschedules it, so it is the same choice). The driver idles while no socket is connected, as on the Bun server.

## Play analytics

After a step commits, `RoomObject` hands the reducer's game signals to `writeSignals` (`analytics-writer.ts`) inside `ctx.waitUntil`. Royalty's human moves and each Seat's deal, vacate and result become one Analytics Engine data point each (binding `ROYALTY_ANALYTICS`, dataset `royalty_play`); the column layout is documented at the top of `analytics-writer.ts` and queries depend on it, so change it only with a new schema version (`blob8`). Each finished Game's archive (every move, bots included; `@projects/room-server/royalty-archive`) is put in R2 (binding `GAME_ARCHIVE`, bucket `royalty-games`) at `royalty/v1/YYYY/MM/DD/<slug>-<gameNumber>.json`. A failed write is logged (`analytics_write_failed` / `archive_write_failed`) and never stops play. Under `wrangler dev` Analytics Engine writes go nowhere and R2 is local; local trends come from the Bun server's OTel metrics in Grafana. Before the first deploy: `wrangler r2 bucket create royalty-games`. To read production archives, sync the bucket down over the S3-compatible API (R2 access keys from the dashboard), e.g. `aws s3 sync s3://royalty-games/royalty/v1 ./r2-games --endpoint-url https://<ACCOUNT_ID>.r2.cloudflarestorage.com`, then `bun analytics:royalty-games --dir "$PWD/r2-games" --from 2026-12-01`.

Room lifecycle goes to **Workers Logs** (`observability.enabled`) through `logEvent` in `log.ts`: one object per line with an `event` field (`room_founded`, `guest_attached`, `guest_detached`, `seat_vacated`, `lobby_full`, `lobby_sync_failed`, `analytics_write_failed`, `archive_write_failed`), filterable in the dashboard. They're for debugging, not trends: no cards and no guest secrets.

## Commands

| Command                                 | Purpose                                                                                                                      |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `bun --filter rooms-worker dev`         | `wrangler dev` on `:8787` (local DOs)                                                                                        |
| `bun --filter rooms-worker deploy`      | `wrangler deploy` (needs CF login)                                                                                           |
| `bun --filter rooms-worker test`        | vitest: `unit` (pure modules in `src/`) and `runtime` (`test/`, the Worker in workerd)                                       |
| `bun --filter rooms-worker check-types` | tsc                                                                                                                          |
| `bun analytics:royalty-games`           | Summarize Game archives (default `apps/server/.data/royalty-games`; `--dir` for an R2 copy)                                  |
| `bun analytics:royalty`                 | Royalty play KPIs from Analytics Engine (needs `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` with Account Analytics: Read) |

## Deploying

`.github/workflows/deploy-rooms-worker.yml` runs `wrangler deploy` after CI passes on `main`, using repo secrets `CLOUDFLARE_API_TOKEN` (Workers Scripts: Edit, plus Workers R2 Storage: Edit for the `GAME_ARCHIVE` binding) and `CLOUDFLARE_ACCOUNT_ID`; it skips when they're unset. The R2 bucket `royalty-games` must exist before a deploy that carries its binding, or the deploy fails. The GitHub Pages site (`apps/static`) finds it through the `VITE_ROOM_HOST` repo variable, e.g. `https://projects-rooms.<subdomain>.workers.dev`.

## Gotchas

- Durable events are written to SQLite **before** the in-memory state moves; the state is rebuilt from them in the constructor whenever the object wakes from hibernation.
- Workspace packages are bundled from their `dist/`, so run `bun build:packages` before `dev`.
- Adding a kind: register its runtime in `room-kinds.ts` (reducer; its `hasOpenSeat` rule; a driver if it feeds itself intents; a `vacate` builder if guests hold Seats). Never use `setTimeout` for Room timers: it dies on hibernation, so go through the alarm.
- **arktype runs jitless here.** Workers forbid `new Function` during a request, and `@projects/room-protocol` builds kind schemas on first decode (inside a request), so JIT arktype throws `EvalError: Code generation from strings disallowed`. `arktype-config.ts` must be imported before anything that loads arktype. Unit tests run in Node and can't catch this; the `runtime` tests run the real runtime and do.
- **Startup CPU is capped by Cloudflare** (deploy error `10021`). Startup is ~40ms locally, which is arktype's own fixed cost; `@projects/room-protocol` builds its kind schemas lazily so they add nothing. Measure with `bunx wrangler check startup` before adding module-level work. The deploy workflow retries `10021` up to 3 times because Cloudflare's check is noisy.
- **Two kinds of test.** Pure modules have `*.test.ts` unit tests beside them in `src/`. `test/*.runtime.test.ts` start the Worker in workerd with wrangler's `createTestHarness` (one per file, so each file has a fresh Lobby) and drive it as browsers do: guest WebSockets and `GET /lobby`, plus `evictDurableObject` to check a Room or the Lobby reloads from SQLite, and `getDurableObjectStorage` to set up an older Lobby. Helpers are in `test/harness.ts`. `test/` has its own tsconfig (Node and Bun types; `src/` has Workers types). `@cloudflare/vitest-pool-workers` isn't used: it supports vitest 4 only, and the repo is on 5. Slugs must match `[A-Za-z0-9]{4,32}`, or the Worker answers 404.
