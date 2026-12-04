import { expect, it } from "vitest";

import { validateTicTacToeSearch } from "./tic-tac-toe-search";

it("plays the easy bot unless a difficulty is chosen", () => {
  expect(validateTicTacToeSearch({})).toEqual({ difficulty: "easy" });
  expect(validateTicTacToeSearch({ difficulty: "nightmare" })).toEqual({ difficulty: "easy" });
});

it("keeps a chosen difficulty", () => {
  expect(validateTicTacToeSearch({ difficulty: "hard" })).toEqual({ difficulty: "hard" });
});
