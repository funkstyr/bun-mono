import type { AnySchema } from "@tanstack/react-router";
import { type } from "arktype";

import type { Difficulty } from "@projects/tic-tac-toe/engine";

const ticTacToeSearchSchema = type({
  "difficulty?": "'easy' | 'medium' | 'hard' | undefined",
});

// `/tic-tac-toe`'s search: the bot's difficulty.
export type TicTacToeSearch = { difficulty: Difficulty };

// Takes the raw search TanStack Router parsed from the URL.
export function validateTicTacToeSearch(search: AnySchema): TicTacToeSearch {
  const parsed = ticTacToeSearchSchema(search);

  if (parsed instanceof type.errors) {
    return { difficulty: "easy" };
  }

  return { difficulty: parsed.difficulty ?? "easy" };
}
