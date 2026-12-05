import type { Title } from "@projects/royalty/engine";

import type { Outcome } from "./choices";
import type { LoadKind } from "./options";

// Everything a load run counts, as seen from the clients. Compare it with the
// server's own numbers in Grafana: they should agree.
export type LoadStats = {
  startedAt: number;
  playersSignedUp: number;
  roomsOpened: number;
  spectators: number;
  outcomes: Record<Outcome, number>;
  gamesAbandoned: number;
  rematches: number;
  movesAccepted: number;
  // Rejections the run provoked on purpose, by reason.
  expectedRejections: Map<string, number>;
  // Rejections it did not expect: a sign of a server bug or a race.
  unexpectedRejections: Map<string, number>;
  errors: Map<string, number>;
  // Client-observed round trip, intent sent → reply received.
  acceptedLatencyMs: Array<number>;
  rejectedLatencyMs: Array<number>;
  royalty: RoyaltyCounts;
};

// Royalty play as the run saw it; the same counts as the Royalty dashboard.
export type RoyaltyCounts = {
  // Finished Games by how many people held Seats at the end.
  gamesFinished: Map<number, number>;
  // Titles people finished with.
  titles: Record<Title, number>;
  seatsDealt: number;
  leaves: number;
  passes: number;
  // Tribute steps people took as the asker.
  tributeAsks: number;
  tributeReturns: number;
};

const TITLES: ReadonlyArray<Title> = ["king", "queen", "third", "joker"];

export function newStats(now: number): LoadStats {
  return {
    startedAt: now,
    playersSignedUp: 0,
    roomsOpened: 0,
    spectators: 0,
    outcomes: { x_won: 0, o_won: 0, draw: 0 },
    gamesAbandoned: 0,
    rematches: 0,
    movesAccepted: 0,
    expectedRejections: new Map(),
    unexpectedRejections: new Map(),
    errors: new Map(),
    acceptedLatencyMs: [],
    rejectedLatencyMs: [],
    royalty: {
      gamesFinished: new Map(),
      titles: { king: 0, queen: 0, third: 0, joker: 0 },
      seatsDealt: 0,
      leaves: 0,
      passes: 0,
      tributeAsks: 0,
      tributeReturns: 0,
    },
  };
}

export function bump(counts: Map<string, number>, key: string): void {
  counts.set(key, (counts.get(key) ?? 0) + 1);
}

function total(counts: ReadonlyMap<string | number, number>): number {
  return [...counts.values()].reduce((sum, n) => sum + n, 0);
}

function gamesFinished(stats: LoadStats, kind: LoadKind): number {
  if (kind === "royalty") {
    return total(stats.royalty.gamesFinished);
  }

  return stats.outcomes.x_won + stats.outcomes.o_won + stats.outcomes.draw;
}

// Nearest-rank percentile; 0 for no samples.
export function percentile(values: ReadonlyArray<number>, p: number): number {
  if (values.length === 0) {
    return 0;
  }

  const sorted = values.toSorted((a, b) => a - b);
  const rank = Math.ceil((p / 100) * sorted.length);

  return sorted[Math.min(sorted.length, Math.max(1, rank)) - 1] ?? 0;
}

export function failures(stats: LoadStats): number {
  return total(stats.errors) + total(stats.unexpectedRejections);
}

function perSecond(count: number, elapsedMs: number): string {
  return (count / Math.max(elapsedMs / 1000, 0.001)).toFixed(1);
}

function perMinute(count: number, elapsedMs: number): string {
  return (count / Math.max(elapsedMs / 60_000, 0.001)).toFixed(1);
}

function latencyLine(values: ReadonlyArray<number>): string {
  const p = (q: number): string => `${percentile(values, q).toFixed(1)}ms`;

  return `p50 ${p(50)}  p95 ${p(95)}  p99 ${p(99)}  max ${p(100)}  (n=${values.length})`;
}

function breakdown(counts: ReadonlyMap<string, number>): string {
  if (counts.size === 0) {
    return "none";
  }

  return [...counts.entries()]
    .toSorted(([, a], [, b]) => b - a)
    .map(([key, n]) => `${key} ${n}`)
    .join(", ");
}

export function formatProgress(stats: LoadStats, now: number, kind: LoadKind): string {
  const elapsed = now - stats.startedAt;

  const games =
    kind === "royalty"
      ? `games ${gamesFinished(stats, kind)} (${stats.royalty.leaves} left midway)`
      : `games ${gamesFinished(stats, kind)} (+${stats.gamesAbandoned} abandoned)`;

  return [
    `${Math.round(elapsed / 1000)}s`,
    games,
    `moves ${stats.movesAccepted} (${perSecond(stats.movesAccepted, elapsed)}/s)`,
    `p95 ${percentile(stats.acceptedLatencyMs, 95).toFixed(1)}ms`,
    `failures ${failures(stats)}`,
  ].join("  ·  ");
}

export function formatReport(stats: LoadStats, now: number, kind: LoadKind): string {
  const elapsed = now - stats.startedAt;

  return [
    `Load run: ${(elapsed / 1000).toFixed(1)}s`,
    "",
    `Players signed up   ${stats.playersSignedUp}`,
    `Rooms opened        ${stats.roomsOpened}  (${stats.spectators} with a spectator)`,
    ...(kind === "royalty" ? royaltyLines(stats, elapsed) : ticTacToeLines(stats, elapsed)),
    "",
    `Move round trip     ${latencyLine(stats.acceptedLatencyMs)}`,
    `Rejection trip      ${latencyLine(stats.rejectedLatencyMs)}`,
    "",
    `Provoked rejections ${breakdown(stats.expectedRejections)}`,
    `Unexpected rejects  ${breakdown(stats.unexpectedRejections)}`,
    `Errors              ${breakdown(stats.errors)}`,
    ...(kind === "royalty"
      ? ["", "Compare in Grafana: human Seats dealt, left mid-Game and human moves"]
      : []),
  ].join("\n");
}

function ticTacToeLines(stats: LoadStats, elapsed: number): Array<string> {
  const { x_won, o_won, draw } = stats.outcomes;

  return [
    `Games finished      ${gamesFinished(stats, "tictactoe")}  (X ${x_won} · O ${o_won} · draw ${draw})`,
    `Games abandoned     ${stats.gamesAbandoned}`,
    `Rematches           ${stats.rematches}`,
    `Moves accepted      ${stats.movesAccepted}  (${perSecond(stats.movesAccepted, elapsed)}/s)`,
  ];
}

function royaltyLines(stats: LoadStats, elapsed: number): Array<string> {
  const { royalty } = stats;

  const bySize = [...royalty.gamesFinished.entries()]
    .toSorted(([a], [b]) => a - b)
    .map(([people, n]) => `${people} ${people === 1 ? "person" : "people"} ${n}`)
    .join(" · ");

  const titles = TITLES.map((title) => `${title} ${royalty.titles[title]}`).join(" · ");

  return [
    `Games finished      ${gamesFinished(stats, "royalty")}  (${bySize || "none"})  ${perMinute(gamesFinished(stats, "royalty"), elapsed)}/min`,
    `Human titles        ${titles}`,
    `Human Seats dealt   ${royalty.seatsDealt}`,
    `Left mid-Game       ${royalty.leaves}`,
    `Human moves         ${stats.movesAccepted}  (${royalty.passes} passes)  ${perSecond(stats.movesAccepted, elapsed)}/s`,
    `Human Tribute steps ${royalty.tributeAsks} asks · ${royalty.tributeReturns} returns`,
  ];
}
