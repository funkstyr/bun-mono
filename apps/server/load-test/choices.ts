import type { StateSnapshotPayload } from "@projects/room-protocol/tictactoe";

// Every random decision a load run makes comes from one seeded source, so a
// `--seed` reproduces the same sequence of choices.
export type Rng = () => number;

type Board = StateSnapshotPayload["board"];

export type Outcome = "x_won" | "o_won" | "draw";

// mulberry32: small, fast, and good enough for picking moves.
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;

  return () => {
    a = (a + 0x6d_2b_79_f5) >>> 0;

    let t = a;

    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);

    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

export function chance(rng: Rng, probability: number): boolean {
  return rng() < probability;
}

// A pause around `averageMs`, anywhere from half to one and a half of it.
export function jitter(rng: Rng, averageMs: number): number {
  return Math.round(averageMs * (0.5 + rng()));
}

function pickFrom(rng: Rng, cells: ReadonlyArray<number>): number | null {
  if (cells.length === 0) {
    return null;
  }

  return cells[Math.floor(rng() * cells.length)] ?? null;
}

export function emptyCell(rng: Rng, board: Board): number | null {
  return pickFrom(
    rng,
    board.flatMap((cell, i) => (cell === null ? [i] : [])),
  );
}

export function occupiedCell(rng: Rng, board: Board): number | null {
  return pickFrom(
    rng,
    board.flatMap((cell, i) => (cell === null ? [] : [i])),
  );
}

export function movesOn(board: Board): number {
  return board.filter((cell) => cell !== null).length;
}

// The finished game's outcome, or null while it is still being played.
export function outcomeOf(snapshot: StateSnapshotPayload): Outcome | null {
  const { status } = snapshot;

  if (status.kind === "draw") {
    return "draw";
  }

  if (status.kind === "won") {
    return status.winner === "X" ? "x_won" : "o_won";
  }

  return null;
}

// The move a game is abandoned before (1 = after X's first move), or null if
// it is played out. Games always start, so abandonment begins after move 1.
export function abandonPoint(rng: Rng, probability: number): number | null {
  if (!chance(rng, probability)) {
    return null;
  }

  return 1 + Math.floor(rng() * 4);
}
