import type { Difficulty, Side } from "./engine";

export const SIDE_STORAGE_KEY = "tic-tac-toe:side";
export const STATS_STORAGE_KEY = "tic-tac-toe:stats";

export type Score = { wins: number; losses: number; draws: number };

export type StatsBlob = Record<Difficulty, Score>;

function emptyScore(): Score {
  return { wins: 0, losses: 0, draws: 0 };
}

export function emptyStats(): StatsBlob {
  return { easy: emptyScore(), medium: emptyScore(), hard: emptyScore() };
}

function isDifficulty(key: string): key is Difficulty {
  return key === "easy" || key === "medium" || key === "hard";
}

function isFiniteNonNegative(value: unknown): value is number {
  return Number.isFinite(value) && Number(value) >= 0;
}

function isScore(value: unknown): value is Score {
  if (!(value instanceof Object)) {
    return false;
  }

  if (!("wins" in value && "losses" in value && "draws" in value)) {
    return false;
  }

  return (
    isFiniteNonNegative(value.wins) &&
    isFiniteNonNegative(value.losses) &&
    isFiniteNonNegative(value.draws)
  );
}

function parseStats(raw: string | null): StatsBlob {
  if (raw === null) {
    return emptyStats();
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(raw);
  } catch {
    return emptyStats();
  }

  if (!(parsed instanceof Object)) {
    return emptyStats();
  }

  const result = emptyStats();

  for (const [key, candidate] of Object.entries(parsed)) {
    if (isDifficulty(key) && isScore(candidate)) {
      result[key] = { ...candidate };
    }
  }

  return result;
}

export function readStats(): StatsBlob {
  if (typeof window === "undefined") {
    return emptyStats();
  }

  return parseStats(window.localStorage.getItem(STATS_STORAGE_KEY));
}

export function writeStats(stats: StatsBlob): void {
  if (typeof window === "undefined") {
    return;
  }

  window.localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(stats));
}

export function readLastUsedSide(): Side {
  if (typeof window === "undefined") {
    return "X";
  }

  const stored = window.localStorage.getItem(SIDE_STORAGE_KEY);

  return stored === "O" ? "O" : "X";
}

export function persistSide(side: Side): void {
  if (typeof window === "undefined") {
    return;
  }

  window.localStorage.setItem(SIDE_STORAGE_KEY, side);
}
