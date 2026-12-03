import { describe, expect, it } from "vitest";

import { enumerateLegalPlays } from "../engine";
import type { Card } from "../engine";
import { playKey, quickPlaysFrom } from "./quick-plays";

const HAND: ReadonlyArray<Card> = [
  { rank: 3, suit: "C" },
  { rank: 3, suit: "S" },
  { rank: 3, suit: "D" },
  { rank: 4, suit: "C" },
  { rank: 5, suit: "H" },
  { rank: 6, suit: "C" },
  { rank: 7, suit: "S" },
  { rank: 9, suit: "C" },
  { rank: 9, suit: "H" },
];

function describePlays(cards: ReadonlyArray<Card>): Array<string> {
  return quickPlaysFrom(enumerateLegalPlays(cards, null)).map(
    (p) => `${p.type}:${p.cards.map((c) => c.rank).join(",")}`,
  );
}

describe("quickPlaysFrom", () => {
  it("leaves singles out", () => {
    expect(describePlays(HAND).some((p) => p.startsWith("single:"))).toBe(false);
  });

  it("offers one play per hand type and set of ranks, whatever the suits", () => {
    const pairsOf3 = describePlays(HAND).filter((p) => p === "pair:3,3");

    expect(pairsOf3).toHaveLength(1);
  });

  it("orders plays by hand type, then length, then lowest rank", () => {
    const plays = describePlays(HAND);
    const firstStraight = plays.findIndex((p) => p.startsWith("straight:"));

    expect(plays.slice(0, 3)).toEqual(["pair:3,3", "pair:9,9", "triple:3,3,3"]);
    expect(plays[firstStraight]).toBe("straight:3,4,5");
    expect(plays.at(-1)).toBe("straight:3,4,5,6,7");
  });

  it("offers nothing for a hand of unrelated singles", () => {
    expect(
      describePlays([
        { rank: 3, suit: "C" },
        { rank: 9, suit: "H" },
      ]),
    ).toEqual([]);
  });
});

describe("playKey", () => {
  it("tells apart two plays of the same ranks in different suits", () => {
    const a = { type: "pair" as const, cards: [HAND[0]!, HAND[1]!] };
    const b = { type: "pair" as const, cards: [HAND[0]!, HAND[2]!] };

    expect(playKey(a)).not.toBe(playKey(b));
  });
});
