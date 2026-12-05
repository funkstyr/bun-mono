import { describe, expect, test } from "vitest";

import { dealGame, finalTitles, startKingTribute, startQueenTribute } from "../engine";
import type { GameState, Seat, Title } from "../engine";
import {
  celebrationFor,
  celebrationLine,
  countdownPercent,
  nextTributeAsks,
  nextTributeLine,
  resultRows,
} from "./results";

// A Game South won, then North, then West: East is the Joker.
const FINISHED: GameState = { ...dealGame(1, "three-of-clubs-holder"), finishingOrder: [2, 0, 3] };

function titlesOf(game: GameState): Record<Seat, Title> {
  const titles = finalTitles(game);

  if (titles === null) {
    throw new Error("the Game isn't over");
  }

  return titles;
}

const TITLES = titlesOf(FINISHED);

describe("resultRows", () => {
  test("orders every Seat King, Queen, 3rd, Joker and marks the viewer's own", () => {
    expect(resultRows(TITLES, 0)).toEqual([
      { seat: 2, title: "king", you: false },
      { seat: 0, title: "queen", you: true },
      { seat: 3, title: "third", you: false },
      { seat: 1, title: "joker", you: false },
    ]);
  });

  test("marks no row for a Spectator", () => {
    expect(resultRows(TITLES, null).map((row) => row.you)).toEqual([false, false, false, false]);
  });
});

describe("nextTributeAsks", () => {
  test("pairs the King with the Joker and the Queen with the 3rd, as the engine's Tribute does", () => {
    const [king, queen] = nextTributeAsks(TITLES);
    const kingTribute = startKingTribute(FINISHED);
    const queenTribute = startQueenTribute(FINISHED);

    expect(king).toEqual({
      role: "king",
      asker: kingTribute.asker,
      target: kingTribute.target,
      cards: kingTribute.cardsToReceive,
    });

    expect(queen).toEqual({
      role: "queen",
      asker: queenTribute.asker,
      target: queenTribute.target,
      cards: queenTribute.cardsToReceive,
    });
  });
});

describe("nextTributeLine", () => {
  test.each<[string, Seat | null, string]>([
    ["King", 2, "Next game: you ask East (Joker) for 2 cards"],
    ["Queen", 0, "Next game: you ask West (3rd) for a card"],
    ["3rd", 3, "Next game: North (Queen) asks you for a card"],
    ["Joker", 1, "Next game: South (King) asks you for 2 cards"],
    [
      "a Spectator",
      null,
      "Next game: South (King) asks East (Joker) for 2 cards, and North (Queen) asks West (3rd) for a card",
    ],
  ])("tells %s what the finish means for the next Tribute", (_who, viewer, line) => {
    expect(nextTributeLine(TITLES, viewer)).toBe(line);
  });
});

describe("celebrationFor", () => {
  test.each<[Title | null, string]>([
    ["king", "confetti"],
    ["queen", "sparkle"],
    ["third", "calm"],
    ["joker", "calm"],
    [null, "none"],
  ])("celebrates a %s finish with %s", (title, celebration) => {
    expect(celebrationFor(title)).toBe(celebration);
  });
});

describe("celebrationLine", () => {
  test("has a line for every finish and none for a Spectator", () => {
    expect(celebrationLine("king")).toBe("You're King!");
    expect(celebrationLine("queen")).toBe("Queen. Nicely done!");
    expect(celebrationLine("third")).toBe("You finished 3rd. On to the next one.");
    expect(celebrationLine("joker")).toBe("Joker — better luck next round");
    expect(celebrationLine(null)).toBeNull();
  });
});

describe("countdownPercent", () => {
  test("runs from 0 to 100 over the wait and stays there", () => {
    expect(countdownPercent(1000, 1000, 1200)).toBe(0);
    expect(countdownPercent(1000, 1600, 1200)).toBe(50);
    expect(countdownPercent(1000, 9000, 1200)).toBe(100);
    expect(countdownPercent(1000, 900, 1200)).toBe(0);
  });
});
