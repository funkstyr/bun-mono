# Royalty Load Test Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `bun load --kind royalty [--profile stress|realistic]` drives Royalty Rooms on a running Bun server with signed-up players who pick moves from their own Table view, for both a capacity test and realistic dashboard traffic.

**Architecture:** Extend `apps/server/load-test/`. The Room socket becomes generic over its kind's snapshot. New pure modules turn a Royalty Table snapshot into the engine's `GameState`, so the real easy/hard strategies can choose moves, and pick illegal intents. A Royalty table driver runs one player loop per human Seat, plus a host-side observer that counts Games. Options gain `--kind`, `--profile`, `--humans` and `--leave`; the stats gain a Royalty section.

**Tech Stack:** Bun, TypeScript, vitest, arktype, `@projects/royalty` (engine + bot), `@projects/room-protocol/royalty`.

**Spec:** `docs/superpowers/specs/2026-12-03-royalty-load-test-design.md`

## Global Constraints

- `--kind tictactoe` (the default) behaves and reports exactly as today. Existing `load-test.test.ts` cases stay green, unchanged.
- Players never see other hands: moves come only from the recipient's `royalty.state_snapshot`.
- Presets (an explicit flag always wins):
  - stress: tables 50, humans 4-4, think 50, leave 0.02, illegal 0.02, spectate 0.1
  - realistic: tables 10, humans 1-3, think 4000, leave 0.1, illegal 0.02, spectate 0.2, **duration 300** (plan's call: Games take minutes at 4s think)
  - royalty with no profile: tables 10, humans 1-4, think 1000, leave 0.05, illegal 0.05, spectate 0.2
- `--profile` without `--kind royalty` is an error. `--rematch` / `--abandon` are tic-tac-toe only and ignored for Royalty.
- Players leave their Room (`room.leave`) at run end; the non-localhost `--url` guard is unchanged.
- House style. Every new file goes in the `apps/server/CLAUDE.md` layout (`bun check:claude-md`). The root `CLAUDE.md` `bun load` row mentions Royalty.

## Review Focus

1. **Long waits for a turn** (realistic: 3 humans × 4s think plus bots) must not trip the socket's 10s timeout. `turnWaitMs(thinkMs)` gives the wait. (Test in Task 3.)
2. **`--profile` mixed with explicit flags.** The flag wins, and `--profile` with tic-tac-toe is refused. (Test in Task 1.)
3. **Illegal intents always match their expected reason.** A pass on a lead expects `cannot_pass_lead`; a card not held expects `illegal_move`. (Test in Task 3.)
4. **A run ending mid-Game.** Players stop moving and still leave cleanly. The run exits 0 with no `leave` errors. (Manual check in Task 5.)
5. **A table of four people, one of whom leaves.** The leaver re-queues and is seated again at a later deal, not stuck. (Manual check in Task 5: the report shows `leaves > 0`, no errors and no unexpected rejections.)

---

### Task 1: Options for Royalty

**Files:**

- Modify: `apps/server/load-test/options.ts`, `apps/server/load-test/load-test.test.ts`

**Interfaces:**

- Produces:

```ts
export type LoadKind = "tictactoe" | "royalty";
export type HumansRange = { min: number; max: number }; // 1 ≤ min ≤ max ≤ 4
// LoadOptions gains:
kind: LoadKind;
humans: HumansRange;
leave: number;
```

- Resolution order for tables/duration/think/illegal/spectate/humans/leave: explicit flag → profile preset → kind default (tic-tac-toe keeps today's defaults). `--humans` takes `N` or `MIN-MAX`. `--profile` takes `stress` or `realistic`. USAGE documents all four new flags and the presets.

- [ ] **Step 1: Write failing tests** in `load-test.test.ts` (`describe("parseOptions — royalty")`):
  - `defaults to tic-tac-toe with today's defaults`: `parseOptions([], 1)` → `kind: "tictactoe"`, `tables: 10`, `thinkMs: 250`.
  - `the stress profile sets its preset`: `["--kind","royalty","--profile","stress"]` → `tables 50, humans {min:4,max:4}, thinkMs 50, leave 0.02, illegal 0.02, spectate 0.1, durationMs 60_000`.
  - `the realistic profile sets its preset`: `tables 10, humans {1,3}, thinkMs 4000, leave 0.1, durationMs 300_000`.
  - `an explicit flag beats the profile`: `["--kind","royalty","--profile","stress","--tables","3"]` → `tables 3`.
  - `royalty without a profile`: `humans {1,4}, thinkMs 1000, leave 0.05`.
  - `refuses a profile for tic-tac-toe` (`ok: false`, message contains `--profile`).
  - `refuses --humans 0, 5 and 3-2`; `accepts --humans 2` as `{2,2}`.
- [ ] **Step 2: Run** `bun --filter server test` → the new cases FAIL.
- [ ] **Step 3: Implement** in `options.ts`. Drop parseArgs defaults for the resolvable flags, so a given flag can be told apart from an absent one.
- [ ] **Step 4: Run** `bun --filter server test` → all PASS (the existing option tests are unchanged).
- [ ] **Step 5: Commit** `feat(server): load-test options for Royalty (--kind, --profile, --humans, --leave)`

---

### Task 2: A kind-generic Room socket

**Files:**

- Modify: `apps/server/load-test/room-socket.ts`, `http.ts`, `table.ts`

**Interfaces:**

- Produces:

```ts
export type SnapshotCodec<T> = { kind: string; parse: (payload: unknown) => T };
export const TICTACTOE_SNAPSHOTS: SnapshotCodec<TicTacToeSnapshot>;
export const ROYALTY_SNAPSHOTS: SnapshotCodec<RoyaltySnapshot>; // "royalty.state_snapshot"
export type Intent = { kind: string; payload: object };
export class RoomSocket<T> {
  latest: T | null;
  static open<T>(url: string, viewer: Player | null, codec: SnapshotCodec<T>): Promise<RoomSocket<T>>;
  send(intent: Intent): Promise<Reply>;
  snapshot(accept: (snap: T) => boolean, timeoutMs?: number): Promise<T>; // default 10_000
  onSnapshot(listener: (snap: T) => void): void;
  leave(): Promise<Reply>; close(): void;
}
// http.ts
export function createRoom(base: string, player: Player, kind: LoadKind): Promise<string>;
```

- `table.ts` passes `TICTACTOE_SNAPSHOTS` and `"tictactoe"`; its behaviour doesn't change.

- [ ] **Step 1:** Refactor as above. A pure refactor: no new test; the existing tests and type checks are the gate.
- [ ] **Step 2: Run** `bun --filter server check-types && bun --filter server test` → PASS.
- [ ] **Step 3: Commit** `refactor(server): load-test Room socket generic over its kind's snapshot`

---

### Task 3: Royalty player view and choices

**Files:**

- Create: `apps/server/load-test/royalty-view.ts`, `apps/server/load-test/royalty-view.test.ts`
- Modify: `apps/server/package.json` (devDependency `"@projects/royalty": "workspace:*"`, then `bun install`), `apps/server/CLAUDE.md`

**Interfaces:**

- Consumes: `RoyaltySnapshot` (Task 2), `Rng`/`chance` from `choices.ts`.
- Produces:

```ts
export function myTurn(snap: RoyaltySnapshot): boolean; // phase playing, mySeat !== null, turn === mySeat, myHand non-empty
export function gameStateFromTable(snap: RoyaltySnapshot): GameState | null; // null unless myTurn
export function chooseMove(snap: RoyaltySnapshot, strategy: "easy" | "hard"): Intent | null; // royalty.play_hand {cards} | royalty.pass {}
export function illegalIntent(
  snap: RoyaltySnapshot,
  rng: Rng,
): {
  intent: Intent;
  expected: ReadonlyArray<"cannot_pass_lead" | "illegal_move" | "illegal_hand">;
};
export function turnWaitMs(thinkMs: number): number; // max(30_000, thinkMs * 8 + 15_000)
export function pickHumans(rng: Rng, range: HumansRange): number;
```

- `gameStateFromTable` builds:
  - own hand from `myHand`; each opponent's hand as `cardCount` placeholder cards;
  - `finishedAt`: the seat's index in finished-seat order if `finished`, else null;
  - `finishingOrder`: the finished seats in seat order;
  - `trick { top, lastPlayer, passedThisTrick: Set(seats with passed) }`, plus `turn` and `log`.
- `illegalIntent`: on a lead (`top === null`), a pass expects `cannot_pass_lead`. Otherwise, a single card not in `myHand` expects `illegal_move` or `illegal_hand` (`royalty-moves.ts` can answer either).

- [ ] **Step 1: Write failing tests** (snapshots built by hand, or from `dealGame(seed, …)` through the royalty `royaltyTable` view if that's simpler):
  - `gameStateFromTable gives the strategy only my hand and opponents' counts`: own hand equals `myHand`; opponent hand lengths equal their `cardCount`; returns null when it isn't my turn.
  - `chooseMove plays a legal Hand from my hand on a lead`: a `royalty.play_hand` whose cards are all in `myHand`; never a pass on a lead.
  - `chooseMove may pass when beating` (one hand where `hard` passes against a top it can't beat → `royalty.pass`).
  - `illegalIntent expects cannot_pass_lead on a lead and illegal_move otherwise`, and the card it sends is not in `myHand` (Review Focus 3).
  - `turnWaitMs covers four slow turns` (Review Focus 1): `turnWaitMs(4000) === 47_000`; `turnWaitMs(50) === 30_000`.
  - `pickHumans stays in range` over 200 seeded draws for `{1,3}`.
- [ ] **Step 2: Run** `bun --filter server test` → FAIL (module missing).
- [ ] **Step 3: Implement** `royalty-view.ts`. `chooseMove` calls `decide({ phase: "play", strategy, state, seat })` from `@projects/royalty/bot`.
- [ ] **Step 4: Run** `bun --filter server test` → PASS.
- [ ] **Step 5: Commit** `feat(server): load-test players choose Royalty moves from their own view`

---

### Task 4: Royalty stats and report

**Files:**

- Modify: `apps/server/load-test/stats.ts`, `load-test.test.ts`

**Interfaces:**

- Produces:

```ts
export type RoyaltyCounts = {
  gamesFinished: Map<number, number>; // by human Seats at the end
  titles: Record<Title, number>; // human Seats' titles
  seatsDealt: number;
  leaves: number;
  passes: number;
};
// LoadStats gains `royalty: RoyaltyCounts` (zeros from newStats).
export function formatProgress(stats: LoadStats, now: number, kind: LoadKind): string;
export function formatReport(stats: LoadStats, now: number, kind: LoadKind): string;
```

- Royalty report lines, replacing the tic-tac-toe game lines:
  - `Games finished` total, with `·` breakdown by human count;
  - `Human titles`;
  - `Human Seats dealt`;
  - `Left mid-Game`;
  - `Human moves N (P passes)`.
- Then the shared latency, rejection and error lines, and a final hint line: `Compare in Grafana: human Seats dealt, left mid-Game and human moves`.

- [ ] **Step 1: Write failing tests:**
  - `the royalty report shows Games by table size and human titles`: build stats with `gamesFinished {1:3, 4:2}`, `titles {king:2,…}`, `seatsDealt 11`, `leaves 1`, `passes 7`, `movesAccepted 40`; the report contains `Games finished      5`, `Human Seats dealt   11`, `Left mid-Game       1`, `40  (7 passes)`.
  - `the tic-tac-toe report is unchanged`: the existing report test, now called with `"tictactoe"`, still passes.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** `bun --filter server test` → PASS.
- [ ] **Step 5: Commit** `feat(server): load-test report for Royalty`

---

### Task 5: Royalty table driver and run wiring

**Files:**

- Create: `apps/server/load-test/royalty-table.ts`
- Modify: `apps/server/load-test/run.ts`, `apps/server/CLAUDE.md` (layout + load-testing section), root `CLAUDE.md` (`bun load` row: "tic-tac-toe or Royalty")

**Interfaces:**

- Consumes: everything above.
- Produces: `export async function runRoyaltyTable(run: Run, players: ReadonlyArray<Player>): Promise<void>`.

Flow:

1. `createRoom(…, players[0], "royalty")`. Open one socket per player (`ROYALTY_SNAPSHOTS`), plus a spectator with probability `spectate`.
2. Each player sends `royalty.claim_seat`. The host sends `royalty.start`.
3. **Host observer** (`onSnapshot` on the host socket): for each new `gameNumber` that reaches phase `playing`, add the human Seats to `seatsDealt`. When `titles` appears for a new `gameNumber`, bump `gamesFinished[humanSeats]` and add the human Seats' titles.
4. **Each player loop**, until the deadline:
   - Await a `myTurn` snapshot (`turnWaitMs`, giving up at the deadline). Sleep `jitter(thinkMs)`.
   - With probability `illegal`, send `illegalIntent` and bucket the reply as expected or unexpected, as `provokeRejection` does.
   - Send `chooseMove`, timed. Count `movesAccepted` and `passes`.
   - Await a snapshot whose `log` grew or whose `gameNumber` changed.
   - **Leaving:** once per Game, with probability `leave`, after 1–5 own moves, send `royalty.release_seat` then `royalty.claim_seat` (queued), count `leaves`, and wait for a snapshot with `mySeat !== null` in a later `gameNumber`.
5. In `finally`: `room.leave` for every player, then close all sockets (same pattern as `leaveAll`).

- `run.ts`:
  - for Royalty, each table signs up `pickHumans(rng, options.humans)` players (`load-{runId}-{i}-{n}`) and calls `runRoyaltyTable`;
  - the Grafana link becomes `/d/projects-royalty/royalty` for Royalty;
  - `formatProgress` and `formatReport` get `options.kind`.

- [ ] **Step 1: Implement** (I/O glue; its pure parts were tested in Tasks 1, 3 and 4).
- [ ] **Step 2: Verify the stress profile:** `bun obs:up`. Start the server with a scratch DB as in `apps/server/CLAUDE.md`, with `OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318`. Then run `bun load --kind royalty --profile stress --tables 10 --duration 45`.
  - Expected: exit 0; `Games finished` > 0; `Unexpected rejects` none; `Errors` none; `Provoked rejections` lists only `cannot_pass_lead` / `illegal_move`.
  - Prometheus: `sum(room_intents_total{room_kind="royalty"})` rose (`curl localhost:9090/api/v1/query`).
- [ ] **Step 3: Verify the realistic profile ending mid-Game** (Review Focus 4 and 5): `bun load --kind royalty --profile realistic --tables 4 --duration 90 --leave 0.5`. Expected: exit 0, `Left mid-Game` > 0, no errors (no `leave:` errors), no unexpected rejections.
- [ ] **Step 4: Verify tic-tac-toe is unchanged:** `bun load --tables 5 --duration 15` → exit 0, same report shape as before.
- [ ] **Step 5: Run** `bun --filter server test && bun --filter server check-types && bun check:claude-md` → PASS.
- [ ] **Step 6: Commit** `feat(server): bun load --kind royalty`, with the verification numbers in the body.
