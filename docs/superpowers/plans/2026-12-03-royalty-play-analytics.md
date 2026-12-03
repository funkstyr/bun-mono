# Royalty Play Analytics Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Record how people play Royalty in Rooms: per-human-move and per-seat-per-Game records to Workers Analytics Engine (prod) and OTel/Grafana (local), plus a full Game archive (bots included) written once per Game to R2 (or a local folder on Bun).

**Architecture:** The Royalty reducer keeps a pure _play log_ of the current Game in its state, built by one fold used by both live handling and rehydrate. From before/after states it returns pure `signals` (move, seat dealt, seat vacated, seat result, game archived). Each host consumes signals after the step commits: the Bun `RoomActor` → OTel instruments + an optional archive sink; the Cloudflare `RoomObject` → Analytics Engine data points + an R2 object. Analytics failures are logged and swallowed.

**Tech Stack:** TypeScript, Bun, vitest, arktype, `@opentelemetry/api`, Cloudflare Workers (Durable Objects, Analytics Engine, R2, Workers Logs), Grafana/Prometheus.

**Spec:** `docs/superpowers/specs/2026-12-03-royalty-play-analytics-design.md`

## Global Constraints

- Analytics must never affect play: a sink/write failure is caught, logged, never rejects an intent or blocks a move.
- Reducers and the engine stay pure (no I/O). Signals come only from `handle`, never from `rehydrate`.
- Pseudonymous player id only (`g-…` on the worker, user id on Bun); never a Prometheus label. No card data in Workers Logs.
- Prometheus labels limited to: `room_kind`, `occupant`, `finished_by`, `strategy`, `action`, `hand_type`, `phase`, `title`, `human_seats`. No slugs, seeds, or player ids.
- Analytics Engine dataset `royalty_play`, binding `ROYALTY_ANALYTICS`; schema version blob `"v1"`.
- R2 bucket `royalty-games`, binding `GAME_ARCHIVE`, key `royalty/v1/YYYY/MM/DD/<slug>-<gameNumber>.json` (UTC date of `endedAt`), `customMetadata: { slug, gameNumber }`.
- Bun archive dir from optional env `ROYALTY_ARCHIVE_DIR` (unset = off); `.data/` gitignored.
- House style: files ≤ 200 lines preferred, > 400 split; every new file listed in its workspace `CLAUDE.md` layout (`bun check:claude-md` enforces); every new `room-server` subpath in `package.json` `exports` and the tsdown entries (`bun check:exports` enforces).
- Each task ends green on `bun --filter <workspace> test` and `check-types`; the Stop hook runs the full gate.

## Review Focus

1. **Room rehydrated mid-Game, then play continues** — the next human move's `decisionMs` is measured from the last replayed event's `ts`, and no second `seat_dealt` is emitted. (Test in Task 3.)
2. **Human leaves mid-Game, bot finishes their hand** — `seat_result` says `occupant: "human"`, `finishedBy: "bot"`, and counts only that human's own moves. (Test in Task 3.)
3. **Analytics Engine / R2 binding throws or rejects** — the move is still committed and broadcast; one `analytics_write_failed` / `archive_write_failed` log line. (Test in Task 6.)
4. **Worker Room with `slug: null`** (founded before slugs were stored) — falls back to the Durable Object id for the index and archive key. (Test in Task 6.)
5. **Pass records** — `handType` absent maps to blob `""` and `cardCount` 0, not `"undefined"`/`NaN`. (Test in Task 6.)

---

### Task 1: Play log in Royalty state

**Files:**

- Create: `packages/room-server/src/royalty-play-log.ts`
- Create: `packages/room-server/src/royalty-play-log.test.ts`
- Modify: `packages/room-server/src/royalty-types.ts` (add `playLog` to `RoyaltyState`)
- Modify: `packages/room-server/src/royalty-reducer.ts` (`initialState`, `handle`, `replay`)
- Modify: `packages/room-server/CLAUDE.md` (layout)

**Interfaces:**

- Produces (exported from `royalty-play-log.ts`):

```ts
export type DealtSlot =
  | { kind: "human"; playerId: string }
  | { kind: "bot"; strategy: StrategyName };
export type LoggedMove = {
  seat: Seat;
  by: "human" | "bot";
  action: "play" | "pass";
  cards: ReadonlyArray<Card>;
  handType: HandType | null;
  phase: "lead" | "beat";
  ts: number;
  decisionMs: number;
  cardsLeftAfter: number;
};
export type LoggedVacate = {
  seat: Seat;
  playerId: string;
  moveIndex: number;
  cardsLeft: number;
  ts: number;
};
export type GameLog = {
  gameNumber: number;
  seed: number;
  opener: Seat;
  startedAt: number;
  dealt: readonly [DealtSlot, DealtSlot, DealtSlot, DealtSlot];
  moves: ReadonlyArray<LoggedMove>;
  vacates: ReadonlyArray<LoggedVacate>;
};
export type PlayLog = { seating: Occupancy; game: GameLog | null };
export function emptyPlayLog(seating: Occupancy): PlayLog;
// `gameBefore` is the engine state before the event was applied (null if none).
export function foldPlayLog(
  log: PlayLog,
  event: RoyaltyEvent,
  gameBefore: GameState | null,
): PlayLog;
```

- `RoyaltyState` gains `playLog: PlayLog`.

Fold rules: `seat_changed` → update `seating`; if a Game is live and a seat that was `human` in `seating` is now `bot`, append a `LoggedVacate` (`moveIndex` = moves so far, `cardsLeft` from `gameBefore.players[seat].hand.length`). `game_started` → new `GameLog` with `dealt` from `seating`, `startedAt = event.ts`. `hand_played` / `passed` → append a `LoggedMove`: `by = event.from === null ? "bot" : "human"`, `phase = gameBefore.trick.top === null ? "lead" : "beat"`, `decisionMs = event.ts - (last move ts ?? startedAt)`, `cardsLeftAfter = held before − cards played`. Other events: unchanged.

- [ ] **Step 1: Write failing tests** in `royalty-play-log.test.ts`:
  - `deal starts a GameLog with dealt seating and startedAt` — after `seat_changed` (seat 1 human `u1`) then `game_started{gameNumber:1, seed:7, opener:0}` at ts 1000: `game.dealt[1]` equals `{kind:"human", playerId:"u1"}`, others `{kind:"bot", strategy:"hard"}`, `startedAt` 1000.
  - `moves record by, phase, decisionMs and cardsLeftAfter` — first move (bot, ts 1500) → `by:"bot"`, `phase:"lead"`, `decisionMs:500`, `cardsLeftAfter: 13 - cards.length`; next human pass at ts 4000 → `by:"human"`, `phase:"beat"`, `decisionMs:2500`.
  - `a human seat turning bot mid-Game logs a vacate` — `vacates[0]` equals `{seat:1, playerId:"u1", moveIndex:<moves so far>, cardsLeft:<held>, ts}`.
  - `rehydrate rebuilds the same playLog as live handling` — drive `royaltyReducer.handle` through a deal and ~10 moves (bots via `bot_tick`, one human), collect durable emitted events, then `rehydrate(initialState, events)`: `toEqual` the live `state.playLog`.
- [ ] **Step 2: Run** `bun --filter @projects/room-server test royalty-play-log` — expect FAIL (module missing).
- [ ] **Step 3: Implement** `royalty-play-log.ts`; add `playLog: emptyPlayLog(allBotOccupancy())` to `initialState`; in `handle`, after a successful result fold `result.emit` with `gameBefore = state.game` into `result.state.playLog`; in `replay`, fold each event with the pre-event `state.game`.
- [ ] **Step 4: Run** `bun --filter @projects/room-server test` — all PASS (existing reducer tests unchanged).
- [ ] **Step 5: Commit** `feat(room-server): keep a play log of the current Royalty Game`

---

### Task 2: Game archive builder

**Files:**

- Create: `packages/room-server/src/royalty-archive.ts`, `royalty-archive.test.ts`
- Modify: `packages/room-server/package.json` (`exports["./royalty-archive"]`), tsdown entry, `CLAUDE.md`

**Interfaces:**

- Consumes: `GameLog` (Task 1).
- Produces:

```ts
export const GAME_ARCHIVE_VERSION = 1;
export type GameArchive = {
  version: 1; gameNumber: number; seed: number; opener: Seat;
  startedAt: number; endedAt: number;
  seating: GameLog["dealt"];
  moves: ReadonlyArray<Omit<LoggedMove, "decisionMs" | "cardsLeftAfter">>;
  vacates: GameLog["vacates"]; titles: Record<Seat, Title>;
};
export function buildGameArchive(log: GameLog, titles: Record<Seat, Title>, endedAt: number): GameArchive;
export const gameArchive: Type<GameArchive>; // arktype validator for readers
```

- [ ] **Step 1: Write failing tests:**
  - `replaying an archive reproduces its titles` — play a full all-bot Game through the reducer, build the archive; `dealGame(archive.seed, "three-of-clubs-holder")` (first Game) + `applyPlay` over `archive.moves` gives `finalTitles` equal to `archive.titles`.
  - `the archive includes bot moves and vacates` — moves with `by:"bot"` present; a mid-Game vacate appears in `vacates`.
  - `gameArchive validates a built archive and rejects a missing seed`.
- [ ] **Step 2: Run** — expect FAIL.
- [ ] **Step 3: Implement**; add the subpath export and tsdown entry.
- [ ] **Step 4: Run** `bun --filter @projects/room-server test && bun check:exports` — PASS.
- [ ] **Step 5: Commit** `feat(room-server): build a replayable Royalty Game archive`

---

### Task 3: Royalty signals from the reducer

**Files:**

- Create: `packages/room-server/src/royalty-signals.ts`, `royalty-signals.test.ts`
- Modify: `packages/room-server/src/types.ts` (`GameSignal` union), `royalty-reducer.ts` (attach `signals`), `CLAUDE.md`

**Interfaces:**

- Consumes: `PlayLog`/`GameLog` (Task 1), `buildGameArchive`, `GameArchive` (Task 2).
- Produces — `GameSignal` becomes:

```ts
export type GameSignal =
  | { kind: "game_started" }
  | { kind: "game_finished"; outcome: string; moves: number; durationMs: number }
  | RoyaltySignal;
export type RoyaltySignal =
  | {
      kind: "royalty.seat_dealt";
      seat: Seat;
      playerId: string;
      gameNumber: number;
      humanSeats: number;
    }
  | {
      kind: "royalty.move";
      seat: Seat;
      playerId: string;
      action: "play" | "pass";
      handType: HandType | null;
      cardCount: number;
      phase: "lead" | "beat";
      cardsLeftAfter: number;
      decisionMs: number;
      gameNumber: number;
      moveIndex: number;
      humanSeats: number;
    }
  | {
      kind: "royalty.seat_vacated";
      seat: Seat;
      playerId: string;
      gameNumber: number;
      moveIndex: number;
      cardsLeft: number;
    }
  | {
      kind: "royalty.seat_result";
      seat: Seat;
      occupant: "human" | "bot";
      finishedBy: "human" | "bot";
      playerId: string | null;
      strategy: StrategyName | null;
      title: Title;
      moves: number;
      passes: number;
      gameNumber: number;
      durationMs: number;
      humanSeats: number;
    }
  | { kind: "royalty.game_archived"; archive: GameArchive };
// royalty-signals.ts
export function royaltySignals(before: RoyaltyState, after: RoyaltyState): Array<GameSignal>;
```

`RoyaltySignal` lives in `royalty-signals.ts` and `types.ts` imports it type-only.

Rules: compare `before.playLog` / `after.playLog`. New `GameLog` → `game_started` + one `seat_dealt` per human dealt seat. Each new `LoggedMove` with `by:"human"` → `royalty.move` (`moveIndex` = its index). Each new vacate → `seat_vacated`. Game decided in `after` (`finalTitles` non-null, wasn't in `before`) → four `seat_result` (`finishedBy:"bot"` iff the dealt human has a vacate for that seat; `moves`/`passes` count only moves by the dealt occupant kind), `game_finished{outcome:"decided", moves, durationMs}`, and `game_archived`. `humanSeats` = dealt human count. `durationMs` = last move ts − `startedAt`.

- [ ] **Step 1: Write failing tests** (drive `royaltyReducer.handle`, read `result.signals`):
  - `a deal emits seat_dealt per human seat and game_started`.
  - `a human play emits one royalty.move; a bot tick emits none`.
  - `the deciding move emits four seat_results, game_finished and game_archived`.
  - `a human who leaves mid-Game is occupant human, finishedBy bot` (Review Focus 2) — `release` mid-Game emits `seat_vacated`; finish with bots; that seat's result has `occupant:"human"`, `finishedBy:"bot"`, `moves` = the human's own count.
  - `after rehydrate mid-Game the next human move times from the last replayed event` (Review Focus 1) — rehydrate from a log whose last event ts is 10_000, human moves at ctx.now 13_000: `decisionMs` 3000; no `seat_dealt` in that result.
  - `rehydrate returns no signals` — the reducer's `rehydrate` returns state only (type-level), assert `royaltySignals(s, s)` is `[]`.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement** `royaltySignals`; in `handle`, on success set `signals: royaltySignals(state, result.state)`. Update `room-metrics.ts` `gameSignalled` to ignore `royalty.*` kinds for now (Task 4 handles them) so types check.
- [ ] **Step 4: Run** `bun --filter @projects/room-server test && bun --filter @projects/room-server check-types` — PASS.
- [ ] **Step 5: Commit** `feat(room-server): Royalty reducer emits play signals`

---

### Task 4: OTel instruments for Royalty (Bun → Grafana)

**Files:**

- Create: `packages/room-server/src/royalty-metrics.ts`, `royalty-metrics.test.ts`
- Modify: `packages/room-server/src/room-metrics.ts` (dispatch `royalty.*` signals), `CLAUDE.md`

**Interfaces:**

- Consumes: `RoyaltySignal` (Task 3).
- Produces: `export function royaltyInstruments(meter: Meter): { record: (signal: RoyaltySignal, base: Attributes) => void }`, instruments cached per meter like `instrumentsFor`.

Instruments (OTel name → Prometheus): `royalty.moves` counter (`occupant=human`, `action`, `hand_type` (`none` on pass), `phase`); `royalty.decision.duration` histogram, unit `s`, buckets `[0.5,1,2,3,5,8,13,20,30,60,120]` (`action`, `phase`); `royalty.seat.results` counter (`occupant`, `finished_by`, `strategy` (`none` for humans), `title`, `human_seats`); `royalty.seats.dealt` counter (`human_seats`); `royalty.seats.vacated` counter; `game_archived` records nothing.

- [ ] **Step 1: Write failing tests** following `room-actor.metrics.test.ts`'s in-memory reader: a `royalty.move` pass increments `royalty_moves` with `hand_type:"none"`; `decision.duration` records `decisionMs/1000`; a `seat_result` carries `finished_by`; no attribute contains a player id (assert attribute keys ⊆ the allowed label list).
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement**; `roomMetrics(...).gameSignalled` forwards `royalty.*` signals to `royaltyInstruments(meter).record(signal, base)`.
- [ ] **Step 4: Run** `bun --filter @projects/room-server test` — PASS.
- [ ] **Step 5: Commit** `feat(room-server): OTel instruments for Royalty play`

---

### Task 5: Bun archive sink

**Files:**

- Modify: `packages/room-server/src/room-actor.ts` (`RoomActorDeps.signalSink`), `room-registry.ts` (pass-through), `CLAUDE.md`
- Create: `apps/server/src/royalty-archive-sink.ts`, `royalty-archive-sink.test.ts`
- Modify: `packages/env/src/server.ts` (`ROYALTY_ARCHIVE_DIR: z.string().min(1).optional()`), `apps/server/.env.example`, `apps/server/src/index.ts` (wire it), `.gitignore` (`.data/`), `apps/server/CLAUDE.md`

**Interfaces:**

- Produces: `RoomActorDeps.signalSink?: (signal: GameSignal, room: { slug: string }) => void` — called after metrics, inside `try/catch` that logs `signal_sink_failed` and continues.
- `export function royaltyArchiveSink(dir: string, write?: (path: string, body: string) => Promise<void>): (signal: GameSignal, room: { slug: string }) => void` — on `royalty.game_archived`, writes `${dir}/YYYY/MM/DD/<slug>-<gameNumber>.json` (UTC date of `archive.endedAt`) with `JSON.stringify({ slug, ...archive })`; default `write` uses `Bun.write` (creates dirs). Rejections are caught and logged.

- [ ] **Step 1: Write failing tests:** path and body for a given archive (`endedAt` 2026-12-03T23:59Z → `2026/12/03`); other signals don't write; a rejecting `write` is swallowed. In `packages/room-server`, an actor test: a throwing `signalSink` doesn't fail the intent.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement**; `index.ts` passes `royaltyArchiveSink(env.ROYALTY_ARCHIVE_DIR)` to the registry only when set.
- [ ] **Step 4: Run** `bun --filter @projects/room-server test && bun --filter server test` — PASS.
- [ ] **Step 5: Commit** `feat(server): write Royalty Game archives to a local folder`

---

### Task 6: Worker → Analytics Engine and R2

**Files:**

- Create: `apps/rooms-worker/src/analytics-writer.ts`, `analytics-writer.test.ts`
- Modify: `apps/rooms-worker/src/room-session.ts` (`RoomStep` ok branch gains `signals: Array<GameSignal>`), `room-session.test.ts`, `room-object.ts` (`Env`, call writer after persist), `wrangler.jsonc`, `CLAUDE.md`

**Interfaces:**

- Consumes: `GameSignal` / `RoyaltySignal` (`@projects/room-server/types`), `GameArchive` (`@projects/room-server/royalty-archive`).
- Produces:

```ts
export type AnalyticsSinks = {
  analytics: Pick<AnalyticsEngineDataset, "writeDataPoint">;
  archive: Pick<R2Bucket, "put">;
  log: (event: string, fields: Record<string, unknown>) => void;
};
export function dataPointFor(signal: GameSignal, slug: string): AnalyticsEngineDataPoint | null;
export function archiveKeyFor(slug: string, archive: GameArchive): string;
export function writeSignals(
  signals: ReadonlyArray<GameSignal>,
  slug: string,
  sinks: AnalyticsSinks,
): Promise<void>;
```

Column layout (document it in a comment and in `apps/rooms-worker/CLAUDE.md`): `indexes:[slug]`; blobs `[type, playerId|"", action|title|"", handType|"", phase|"", occupant|"", strategy|"", "v1", finishedBy|""]` where `type ∈ move|seat_dealt|seat_result|seat_vacated`; doubles `[seat, cardCount, cardsLeft(After), decisionMs, gameNumber, moveIndex, humanSeats, moves, passes, durationMs]` (0 where absent). `game_started` / `game_finished` / `game_archived` → `null` (archive goes to R2).

`Env` gains `ROYALTY_ANALYTICS: AnalyticsEngineDataset; GAME_ARCHIVE: R2Bucket`. `wrangler.jsonc` gains `"analytics_engine_datasets": [{ "binding": "ROYALTY_ANALYTICS", "dataset": "royalty_play" }]` and `"r2_buckets": [{ "binding": "GAME_ARCHIVE", "bucket_name": "royalty-games" }]`. In `apply`, after persisting and broadcasting: `this.ctx.waitUntil(writeSignals(step.signals, room.slug ?? this.ctx.id.toString(), sinks))`.

- [ ] **Step 1: Write failing tests** (`analytics-writer.test.ts`, fakes for both bindings):
  - `a human pass maps to blob handType "" and cardCount 0` (Review Focus 5).
  - `seat_result maps title into blob3 and finishedBy into blob9`.
  - `game_archived puts one object at royalty/v1/2026/12/03/<slug>-4.json with customMetadata`.
  - `a throwing writeDataPoint and a rejecting put are logged and do not throw` (Review Focus 3): logs `analytics_write_failed` / `archive_write_failed`.
  - `room-session.test.ts`: `stepRoom` passes the reducer's `signals` through (empty array when absent).
  - Null slug fallback (Review Focus 4): unit-test the small `slugFor(room, id)` helper you add to `room-session.ts`.
- [ ] **Step 2: Run** `bun --filter rooms-worker test` — FAIL.
- [ ] **Step 3: Implement**; existing runtime tests prove the Worker still starts with the new bindings.
- [ ] **Step 4: Run** `bun --filter rooms-worker test && bun --filter rooms-worker check-types` — PASS.
- [ ] **Step 5: Commit** `feat(rooms-worker): Royalty play to Analytics Engine and Game archives to R2`

---

### Task 7: Structured Workers Logs

**Files:**

- Create: `apps/rooms-worker/src/log.ts`, `log.test.ts`
- Modify: `room-object.ts`, `room-listing.ts` (replace the two `console.warn/error` calls), `analytics-writer.ts` default `log`, `CLAUDE.md`

**Interfaces:**

- Produces: `export function logEvent(event: string, fields?: Record<string, unknown>, level?: "info" | "warn" | "error"): void` — one `console.log|warn|error({ event, ...fields })` object (Workers Logs indexes object fields).

Events: `room_founded {slug, kind, visibility}`, `guest_attached {slug, role}`, `guest_detached {slug, role}`, `seat_vacated {slug}`, `lobby_full {slug}`, `lobby_sync_failed {slug, call, error}`, `analytics_write_failed`, `archive_write_failed`. No cards, no guest secrets.

- [ ] **Step 1: Write failing test:** `logEvent` calls the console method for its level with `{ event, ...fields }`.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement** and wire the call sites.
- [ ] **Step 4: Run** `bun --filter rooms-worker test` — PASS.
- [ ] **Step 5: Commit** `feat(rooms-worker): structured Workers Logs for Room lifecycle`

---

### Task 8: Grafana Royalty dashboard

**Files:**

- Create: `infra/observability/grafana/dashboards/royalty.json`
- Modify: `infra/observability/CLAUDE.md`

Panels (PromQL over `royalty_*`, same KPIs as the spec table): human games finished per day by `human_seats` (`royalty_seat_results_total{occupant="human"}`); human title distribution with `finished_by="human"` by `human_seats`; humans vs bots title distribution side by side (by `occupant`); pass rate lead vs beat (`royalty_moves_total{action="pass"}` ÷ all, by `phase`); hand-type mix by `phase`; decision time p50/p90 by `phase` (`histogram_quantile` over `royalty_decision_duration_seconds_bucket`); mid-game leave rate (`royalty_seats_vacated_total` ÷ `royalty_seats_dealt_total`).

- [ ] **Step 1:** Write the dashboard, provisioned like `rooms.json` (same datasource uid, folder).
- [ ] **Step 2: Verify:** `bun obs:up`, run the server with `OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318`, play a Royalty Room to the end; every panel shows data in Grafana (:3002). Record which panels you checked in the commit body.
- [ ] **Step 3: Commit** `feat(observability): Royalty play dashboard`

---

### Task 9: Analytics Engine queries + `bun analytics:royalty`

**Files:**

- Create: `apps/rooms-worker/scripts/royalty-queries.ts`, `royalty-queries.test.ts`, `royalty-analytics.ts`
- Modify: `apps/rooms-worker/package.json` (`"analytics:royalty": "bun scripts/royalty-analytics.ts"`), `vitest.config.ts` (unit project includes `scripts/**/*.test.ts`), `test/tsconfig.json` or a `scripts/tsconfig.json` with Bun types, root `package.json` (`"analytics:royalty": "bun --filter rooms-worker analytics:royalty"`), root `CLAUDE.md` command table, `apps/rooms-worker/CLAUDE.md`

**Interfaces:**

- Produces: `export const ROYALTY_QUERIES: Record<string, (days: number) => string>` — one SQL per KPI against `royalty_play`, each filtering `blob8 = 'v1'` and `timestamp > NOW() - INTERVAL '<days>' DAY`, counting with `SUM(_sample_interval)`.
- `royalty-analytics.ts [--days 7] [--kpi name]` POSTs each query to `https://api.cloudflare.com/client/v4/accounts/${CLOUDFLARE_ACCOUNT_ID}/analytics_engine/sql` with `Authorization: Bearer ${CLOUDFLARE_API_TOKEN}`, prints a table; exits 1 with a clear message if either env var is missing.

- [ ] **Step 1: Failing test:** every query references `royalty_play`, `blob8 = 'v1'`, `_sample_interval`, and the requested day count.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** `bun --filter rooms-worker test` — PASS; `bun analytics:royalty` without env prints the missing-var message.
- [ ] **Step 5: Commit** `feat(rooms-worker): Analytics Engine KPI queries`

---

### Task 10: Game archive reader + `bun analytics:royalty-games`

**Files:**

- Create: `apps/rooms-worker/scripts/archive-summary.ts`, `archive-summary.test.ts`, `royalty-games.ts`
- Modify: `apps/rooms-worker/package.json`, root `package.json` (`analytics:royalty-games`), root `CLAUDE.md`, `apps/rooms-worker/CLAUDE.md`

**Interfaces:**

- Consumes: `gameArchive` validator, `GameArchive` (Task 2).
- Produces: `export function summarizeArchives(archives: ReadonlyArray<GameArchive>): ArchiveSummary` where `ArchiveSummary = { games: number; byOccupant: Record<"human" | `bot:${StrategyName}`, { moves: number; passRate: number; handTypes: Record<HandType, number>; titles: Record<Title, number> }>; medianMoves: number; medianDurationMs: number }`.
- `royalty-games.ts --from YYYY-MM-DD [--to YYYY-MM-DD] [--local <dir>]` reads either a local dir (Bun's `ROYALTY_ARCHIVE_DIR` layout) or R2 via `GET /accounts/{id}/r2/buckets/royalty-games/objects?prefix=royalty/v1/YYYY/MM/DD/` + object GETs with the same token; validates each with `gameArchive` (skips and counts invalid ones); prints the summary.

- [ ] **Step 1: Failing tests:** two hand-built archives (one with a vacate) → counts per occupant are right, a vacated human's later moves count under the bot; pass rate = passes ÷ moves.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** tests PASS; `bun analytics:royalty-games --local .data/royalty-games --from <today>` after Task 5's manual Game prints a summary.
- [ ] **Step 5: Commit** `feat(rooms-worker): summarize Royalty Game archives`

---

## Deploy notes (not tasks)

Before deploying the worker: create the R2 bucket `royalty-games` (`wrangler r2 bucket create royalty-games`; R2 may require a payment method on the account) — the Analytics Engine dataset is created on first write. For the scripts, create an API token with _Account Analytics: Read_ and _R2: Read_.
