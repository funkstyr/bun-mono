# Royalty play analytics — design

Date: 2026-12-03 · Status: draft for review

## Intent

Learn how people actually play Royalty in multiplayer Rooms: how they place, how they move, how long they take, when they leave. Production data lands in **Cloudflare Workers Analytics Engine** (the guest Rooms worker is where real traffic is). Local dev shows the **same KPIs in Grafana**, so changes can be checked before they ship.

This is the first step toward later work on bot difficulty and bot self-play, but neither is in scope here.

## Goals

- One record per **human move** (play or pass) and one per **seat per finished game**, from real Royalty Rooms.
- The same records reach Analytics Engine in production and OTel → Prometheus → Grafana locally, with matching KPIs.
- Structured **Workers Logs** lines for Room lifecycle events (founded, guest joined/left, seat vacated to a bot, Lobby errors), for debugging. Not for trends.
- A **Game archive**: when a Game ends, one R2 object holding the whole Game (deal seed, seating, every move by every seat, bots included, with timestamps, final titles). Bot activity is captured here, once, at the end of the Game, not move by move.
- A Grafana dashboard (`infra/observability/grafana/dashboards/royalty.json`) and a saved set of Analytics Engine SQL queries for the same KPIs.

## Non-goals

- Bot difficulty tuning, new strategies, or "is it a fair challenge" scoring.
- Bot self-play feeding analytics (the existing `sim/run-batch.ts` stays as is).
- Per-move Analytics Engine records for **bot** moves. Bot moves are captured only in the end-of-Game archive (section 3).
- Tic-tac-toe analytics beyond what already exists.
- Any in-app analytics UI.

## Anti-goals

- **Analytics must never affect play.** A failed or slow write is swallowed (and logged), never blocks a move, never rejects an intent.
- **No raw secrets or personal data.** Only the already-public pseudonymous player id (`g-…` on the worker, user id on Bun) may appear, and never as a Prometheus label.
- **Reducers stay pure.** No I/O in `royalty-reducer` or the engine; they only return data.
- **No double counting on rehydrate.** Replaying the event log after a Durable Object wakes must not re-emit analytics.

## Constraints

- Workers Free plan. Analytics Engine free tier is roughly 100k data points/day and 10 blobs + 20 doubles + 1 index per point; at hobby traffic (~20 human-move points per human per game) this is ample.
- Analytics Engine writes are a no-op under local `wrangler dev`; local KPIs come from the Bun server path via OTel.
- Prometheus label cardinality: hand types (6), titles (4), human/bot, strategy (2), phase (lead/beat) are fine; player ids, seeds and Room slugs are not labels.
- House style (`house-style` skill): small files, pure modules unit-tested, fast tests.

## Approaches considered

- **A. Per-seat game summary only.** Cheap, answers placement and leave rates, but can't say what people do on a turn.
- **B. A + per-human-move records.** ← **Chosen.** "How people play" lives in moves; cost stays inside free limits.
- **C. A + full event log to R2 for replay.** ← **Added on top of B.** Gives every move, bots included, written once per Game.

## Design

### 1. Signals from the Royalty reducer (pure)

The reducer contract already allows `signals?: Array<GameSignal>` on a successful step (`packages/room-server/src/types.ts`); tic-tac-toe uses it, Royalty doesn't, and the worker ignores signals entirely.

Extend `GameSignal` with Royalty-specific variants (names are the builder's call):

- `royalty.move` — emitted for each **human** play or pass (not bot ticks):
  - `seat`, `playerId`, `action` (`play` | `pass`)
  - `handType` (engine `HandType`, absent on pass), `cardCount`
  - `phase`: `lead` (table empty) or `beat`
  - `cardsLeftAfter`
  - `decisionMs`: time since the turn passed to this seat
  - `gameNumber`, `moveIndex`
  - `humanSeats`: how many of the four seats are human
- `royalty.seat_dealt` — emitted once per **human** seat at each deal: `seat`, `playerId`, `gameNumber`, `humanSeats`. This is the denominator for leave rate, so a game every human abandoned (bots idle when no socket is connected, so it never reaches `game_ended`) still counts its dealt seats.
- `royalty.seat_result` — emitted once per seat when a game ends:
  - `seat`, `occupant` **as dealt** (`human` | `bot`), `playerId` (humans), `strategy` (bots)
  - `finishedBy`: `human` | `bot` — a human who left mid-game is replaced by a `hard` bot that plays on with their hand; their result still reports `occupant=human` but `finishedBy=bot`, so human-title KPIs filter on `finishedBy=human`
  - `title` (king/queen/third/joker), `moves`, `passes` (the dealt human's own moves only)
  - `gameNumber`, `durationMs`, `humanSeats` (as dealt)
  - With the Room slug (`index1`) and `gameNumber`, the four seat records of one game can be joined.
- `royalty.seat_vacated` — a human seat handed back to a bot mid-game (`vacate` or `release` while a game is live): `seat`, `playerId`, `gameNumber`, `moveIndex`, `cardsLeft`. This is the "left mid-game" signal.
- Royalty also emits the existing `game_started` / `game_finished` signals so the current room dashboard covers Royalty too.

**Dealt occupancy.** `RoyaltyState` keeps, per seat, who was dealt in (human id or bot strategy) and that player's move/pass counts for the current game; it is set at deal and rebuilt on replay from `seat_changed` / `game_started` / move events.

A game no human finishes is **not** given a synthetic "abandoned" result: it simply has `seat_dealt` (and usually `seat_vacated`) records and no `seat_result`. "Games finished" therefore counts only games that actually finished, which is the truthful number.

**Decision time** needs the moment the turn moved. `RoyaltyState` gains a `turnStartedAt` (ms) set from `ctx.now()` whenever the turn changes (a move, a deal). On rehydrate it is set from the last replayed event's `ts` — approximate, which is fine. `rehydrate` emits nothing, so there is no double counting.

Signal-building lives in its own pure module (e.g. `royalty-signals.ts`) with unit tests over before/after states.

### 2. Host outlets

A small `AnalyticsSink` shape per host consumes signals after a step commits:

- **Bun (`room-actor.ts`):** already forwards signals to `RoomMetrics.gameSignalled`. Extend `room-metrics.ts` with Royalty instruments:
  - `royalty.moves` counter — labels: `occupant=human`, `action`, `hand_type`, `phase`
  - `royalty.decision.duration` histogram (s) — labels: `action`, `phase`
  - `royalty.seat.results` counter — labels: `occupant`, `strategy`, `title`, `human_seats`
  - `royalty.cards_left_at_out` histogram — labels: `occupant`
  - `royalty.seats.vacated` counter, `royalty.seats.dealt` counter (labels: `human_seats`)
- **Worker (`apps/rooms-worker`):** `stepRoom` returns `signals` alongside `events`. After the events are persisted, `room-object.ts` hands signals to a writer that maps each one to `env.ROYALTY_ANALYTICS.writeDataPoint(...)`. The mapping (signal → `{ indexes, blobs, doubles }`) is a pure, unit-tested function, with a fixed, documented column order. Proposed schema:
  - `index1`: Room slug (sampling key)
  - `blob1`: record type (`move` | `seat_dealt` | `seat_result` | `seat_vacated`)
  - `blob2`: playerId (or empty for bots)
  - `blob3`: action / title
  - `blob4`: handType
  - `blob5`: phase
  - `blob6`: occupant
  - `blob7`: strategy
  - `blob8`: schema version (`v1`)
  - `blob9`: finishedBy
  - `double1..n`: seat, cardCount, cardsLeft, decisionMs, gameNumber, moveIndex, humanSeats, moves, passes, durationMs
- Writes are wrapped so a throw is logged (`analytics_write_failed`) and swallowed.

A new Analytics Engine dataset binding goes in `wrangler.jsonc` (`analytics_engine_datasets`: `ROYALTY_ANALYTICS` → dataset `royalty_play`). The worker's `Env` type and test harness get the binding (a stub that records points in tests).

### 3. Game archive (R2)

When a Game ends, the host writes **one** JSON object for it. This is the only place bot moves are recorded.

- **Contents:** schema version, Room slug, `gameNumber`, the deal `seed` (safe to keep now that the Game is over; it is still never sent on the wire before then), opener, `startedAt` / `endedAt`, seating as dealt (human `playerId` or bot `strategy` per seat), and the ordered moves: `{ seat, action, cards, handType, phase, ts }` for **every** seat. It also records vacates (when a seat passed from a person to a bot) and the final titles. With the seed and the moves, a Game can be replayed through the engine exactly.
- **Where it comes from:** a pure `buildGameArchive(state, endedAt)` in `room-server`. The reducer state already holds the Game's history (`GameState` keeps its plays; the builder confirms it is complete, or the reducer keeps a move list for the current Game). The archive is returned as a new `royalty.game_archived` signal at `game_ended`, so it goes through the same signal path as everything else and is never produced on rehydrate.
- **Worker:** a new R2 binding `GAME_ARCHIVE` (bucket `royalty-games`). After the step commits, the object is written to `royalty/v1/YYYY/MM/DD/<slug>-<gameNumber>.json`, with the slug and game number as `customMetadata`. Write failures are logged (`archive_write_failed`) and swallowed. Under `wrangler dev`, R2 is simulated locally, so the archive works in dev too.
- **Bun:** writes the same JSON to a local directory (e.g. `.data/royalty-games/`, gitignored), configurable or off via env. It isn't sent to Grafana.
- **Reading it:** a `bun analytics:royalty-games` script lists and downloads archives for a date range (remote via the R2 API, or the local directory) and prints summaries: bot vs human pass rates, hand-type mix by strategy, game length. A later step could stream these into R2 Iceberg tables (Cloudflare's Basin/R2 SQL) for SQL querying, but that isn't in scope.
- **Size:** about 5–15 KB per Game. The R2 free tier (10 GB, 1M writes/month) covers hundreds of thousands of Games. No lifecycle rule for now.

### 4. Workers Logs (debugging)

Structured `console.log({ event: "...", ... })` JSON lines from `room-object.ts` / `room-listing.ts` for: Room founded (kind, visibility), guest attached/detached (role), seat vacated, alarm work done, Lobby call failures (already present; normalise to the same shape). No card data in logs. `observability.enabled` is already on.

### 5. KPIs and dashboards

The same set on both sides:

| KPI                                                   | From                           |
| ----------------------------------------------------- | ------------------------------ |
| Human games finished per day, by `humanSeats`         | `seat_result` (occupant=human) |
| Human finishing-title distribution (vs bot tables)    | `seat_result`                  |
| Pass rate on lead vs beat                             | `move`                         |
| Hand-type mix for humans (lead vs beat)               | `move`                         |
| Decision time p50/p90 by phase                        | `move`                         |
| Mid-game leave rate (vacated / human seats dealt)     | `seat_vacated` ÷ `seat_result` |
| Game length (moves, duration) for games with ≥1 human | `seat_result`                  |

- **Grafana:** new `royalty.json` dashboard, provisioned like `rooms.json`.
- **Cloudflare:** a `docs/` page (or `apps/rooms-worker/analytics.md`) with the SQL API queries for each KPI, plus a `bun` script (e.g. `bun analytics:royalty`) that runs them via the Analytics Engine SQL API with an API token from the environment and prints a table. A hosted dashboard is out of scope.

### 6. Testing

- Unit: signal building (each move kind, bot moves emit nothing per-move, a deal emits one `seat_dealt` per human seat, end of game emits four seat results, vacate mid-game then bot finishes → `occupant=human, finishedBy=bot`, rehydrate emits nothing and rebuilds dealt occupancy); AE row mapping; Bun metrics instruments (pattern in `room-actor.metrics.test.ts`).
- Unit: `buildGameArchive` round-trips: replaying the archived seed and moves through the engine reproduces the final titles, and the archive includes bot moves and vacates.
- Worker runtime test: a finished Game writes exactly one R2 object (local R2 in workerd).
- Worker runtime test: a Royalty game in workerd with a stub dataset records the expected point count and types.
- No e2e changes.

## Decided by the user

- Focus: how people play; bot challenge/difficulty later.
- Production store: Workers Analytics Engine. Local: Grafana with matching KPIs.
- Granularity: option B (per human move + per seat per game), **plus option C**: a full Game archive in R2 written once at the end of each Game, which is where bot activity is captured.

## My calls (correctable)

- Include the pseudonymous player id in Analytics Engine (not in Prometheus), so "games per player" and returning-player trends are possible.
- Bot moves are not recorded per move.
- The schema-version blob, so the column layout can change later without mixing data.
- Royalty also emits the generic `game_started`/`game_finished` signals.
- Leave rate uses a per-deal `seat_dealt` record as its denominator instead of synthesising an "abandoned" outcome for games nobody finished.
- `seat_result` reports the occupant **as dealt**, plus `finishedBy`, so a human who left isn't counted as a bot (or credited with the bot's finish).
- A Game nobody was dealt into (bots playing on for a Spectator after every person left) records only the generic `game_finished`: no seat results and no archive, so idle tabs don't fill Analytics Engine and R2 with Games no person played.
- Title KPIs are shown both ways: humans split by how many humans were at the table, and humans vs the bots at the same tables.

## Left to the builder

Signal and instrument names, file split, exact AE column order (once documented), the SQL helper script's shape, histogram buckets, and log line field names.
