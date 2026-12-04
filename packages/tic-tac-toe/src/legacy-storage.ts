import { type } from "arktype";

import type { Difficulty, Side } from "./engine";
import type { Score } from "./storage";

// Reads the values the game stored before its TanStack DB collections, with the
// same rules the old reader applied, so a migrated player sees what they saw before.

const DIFFICULTIES: ReadonlyArray<Difficulty> = ["easy", "medium", "hard"];

const count = "number.integer >= 0";

// `tic-tac-toe:stats`: JSON { easy, medium, hard }, each { wins, losses, draws }.
const statsBlob = type("string.json.parse").to({
  "easy?": "unknown",
  "medium?": "unknown",
  "hard?": "unknown",
});

const legacyScore = type({ wins: count, losses: count, draws: count });

// A Difficulty whose Score is missing or malformed is skipped; the rest are kept.
export function legacyStats(raw: string): ReadonlyArray<[Difficulty, Score]> {
  const blob = statsBlob(raw);

  if (blob instanceof type.errors) {
    return [];
  }

  return DIFFICULTIES.flatMap((difficulty): Array<[Difficulty, Score]> => {
    const score = legacyScore(blob[difficulty]);

    if (score instanceof type.errors) {
      return [];
    }

    return [[difficulty, { wins: score.wins, losses: score.losses, draws: score.draws }]];
  });
}

// `tic-tac-toe:side`: the bare text "X" or "O" (not JSON). Anything else meant X.
export function legacySide(raw: string): Side {
  return raw === "O" ? "O" : "X";
}
