import { expect, test } from "vitest";

import { classifyHand } from "../engine";
import type { Card } from "../engine";
import { playLabel } from "./play-label";

function label(cards: ReadonlyArray<Card>): string {
  return playLabel(classifyHand(cards));
}

test("with nothing selected, or no Hand, Play plays cards", () => {
  expect(playLabel(null)).toBe("Play cards");
  expect(label([])).toBe("Play cards");
  expect(
    label([
      { rank: 3, suit: "C" },
      { rank: 9, suit: "H" },
    ]),
  ).toBe("Play cards");
});

test("Play names the Hand type the selection makes", () => {
  expect(label([{ rank: 7, suit: "C" }])).toBe("Play single");
  expect(
    label([
      { rank: 7, suit: "C" },
      { rank: 7, suit: "H" },
    ]),
  ).toBe("Play doubles");
  expect(
    label([
      { rank: 7, suit: "C" },
      { rank: 7, suit: "H" },
      { rank: 7, suit: "S" },
    ]),
  ).toBe("Play triples");
  expect(
    label([
      { rank: 7, suit: "C" },
      { rank: 7, suit: "H" },
      { rank: 7, suit: "S" },
      { rank: 7, suit: "D" },
    ]),
  ).toBe("Play quads");
  expect(
    label([
      { rank: 5, suit: "S" },
      { rank: 6, suit: "S" },
      { rank: 7, suit: "S" },
    ]),
  ).toBe("Play run");
  expect(
    label([
      { rank: 5, suit: "C" },
      { rank: 5, suit: "S" },
      { rank: 6, suit: "C" },
      { rank: 6, suit: "S" },
      { rank: 7, suit: "C" },
      { rank: 7, suit: "S" },
    ]),
  ).toBe("Play doubles run");
});

// "Play log" is another control: no Play label may be a word-subset of it, or of "Play again".
test("no Play label is a word-subset of another control's name", () => {
  const labels = [
    null,
    ...(["single", "pair", "triple", "bomb", "straight", "doubles-straight"] as const),
  ];

  for (const type of labels) {
    const text = playLabel(type === null ? null : { type, cards: [] });

    expect(text.split(" ").length).toBeGreaterThan(1);
    expect(["Play log", "Play again"]).not.toContain(text);
  }
});
