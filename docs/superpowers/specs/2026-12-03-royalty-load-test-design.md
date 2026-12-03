# Royalty load test — design

Date: 2026-12-03 · Status: approved

## Intent

Extend `bun load` so it can drive Royalty Rooms on a running Bun server, for two jobs: a **stress test** (how many tables the server handles, round-trip latency) and **realistic traffic** that fills the Royalty dashboard (PR #143) with believable trends.

## Goals

- `bun load --kind royalty` plays Royalty Rooms through the real HTTP + WebSocket path, the same as `--kind tictactoe` (the default, unchanged).
- Two presets: `--profile stress` and `--profile realistic`; any explicit flag overrides a preset.
- An end-of-run report whose counts can be checked against Grafana.

## Non-goals

- Bot difficulty tuning; new strategies.
- Loading the rooms-worker (Cloudflare). This drives the Bun server only.
- Changing `--kind tictactoe` behaviour or its defaults.

## Anti-goals

- No cheating players: a load-test player chooses moves only from what its own Table snapshot shows.
- No real-user side effects beyond what `bun load` already does (it already refuses a non-localhost `--url` without `--allow-remote`).

## Constraints

- Bots pace the Game server-side (`BOT_PLAY_MS` 500ms, `BOT_PASS_MS` 250ms, `BETWEEN_GAMES_MS` 1200ms); the fastest load comes from four-person tables.
- Each user can be a Member of at most `MEMBERSHIP_CAP` (10) Rooms; a Royalty Room holds up to `ROYALTY_MEMBER_CAP` (12) Members. Players leave their Room (`room.leave`) at the end of a run, as tic-tac-toe tables do.
- House style; pure modules unit-tested in `load-test.test.ts` style.

## Approaches

- **Extend `bun load` with `--kind royalty`.** ← chosen. Reuses sign-up, run loop, stats and reporting.
- Separate `bun load:royalty` script. Rejected: duplicates the shared infrastructure.
- In-process feeder straight into OTel. Rejected: skips the server, so it can't measure capacity.

## Design

- **Player view → strategy.** The easy and hard strategies read only the mover's own hand, opponents' card counts, `finishedAt`, the play log and the trick top. A pure `gameStateFromTable(snapshot)` builds a `GameState` from a `royalty.state_snapshot` (own hand from `myHand`; opponents' hands as placeholders of their `cardCount`; `trick.top`, `lastPlayer`, `passedThisTrick` from the seats' `passed`; `log`; `turn`). Each player gets easy or hard at random (seeded).
- **A table:** the creator creates a Royalty Room (`createRoom` with kind `royalty`), then 0–3 more signed-up players join. Each claims a Seat; the creator sends `royalty.start`. Bots fill empty Seats. On its turn a player waits a jittered think time, then plays or passes via the strategy. The table plays Game after Game until the deadline, then every player leaves the Room.
- **Misbehaviour (probabilities):**
  - `--leave`: once per Game, a player may release their Seat mid-Game (a bot plays on) and claim again, queuing for a later Game.
  - `--illegal`: before a move, send a Hand they don't hold or a pass on a lead; the server must reject it (counted as an expected rejection).
  - `--spectate`: the Room gets a spectator connection.
- **Options:** `--kind tictactoe|royalty` (default tictactoe), `--profile stress|realistic` (Royalty only), `--humans <min>-<max>` (people per table, 1–4).
  - stress: tables 50, humans 4-4, think 50ms, leave 0.02, illegal 0.02, spectate 0.1
  - realistic: tables 10, humans 1-3, think 4000ms (wide jitter), leave 0.1, illegal 0.02, spectate 0.2
  - with no profile: tables 10, humans 1-4, think 1000ms, leave 0.05, illegal 0.05, spectate 0.2
- **Stats & report:** Games finished by human-seat count, people's titles, human moves and passes, mid-Game leaves, Seats dealt to people, expected vs unexpected rejections, errors, round-trip p50/p95/p99. The report links the Royalty dashboard (`/d/projects-royalty/royalty`) and names the counts to compare (Seats dealt, leaves, moves).
- **Docs:** `apps/server/CLAUDE.md` load-testing section and the root command table.

## Left to the builder

File split inside `load-test/` (a Royalty table module and a Royalty socket wrapper or a kind-generic socket), exact jitter shape, how players are spread across tables, progress line format.
