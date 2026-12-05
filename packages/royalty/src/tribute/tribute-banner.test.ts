import { describe, expect, it } from "vitest";

import type { Card, TributeState } from "../engine";
import { lastTributeStep, tributeHeadline, tributeOutcome } from "./tribute-banner";
import type { TributeStep } from "./tribute-banner";
import type { ShownTribute } from "./tribute-bundle";

const TWO_HEARTS: Card = { rank: "2", suit: "H" };
const ACE_SPADES: Card = { rank: "A", suit: "S" };

// West (King) asks East (Joker).
const KING_ASKS: TributeState = {
  asker: 3,
  target: 1,
  cardsToReceive: 2,
  capRemaining: 4,
  received: [],
  missed: [],
  returned: [],
  phase: "ask",
  returnsRemaining: 2,
};

// North (Queen) asks South (3rd).
const QUEEN_ASKS: TributeState = {
  ...KING_ASKS,
  asker: 0,
  target: 2,
  cardsToReceive: 1,
  capRemaining: 2,
  returnsRemaining: 1,
};

const shown = (role: ShownTribute["role"], current: TributeState): ShownTribute => ({
  role,
  current,
  askerHand: [],
  targetHand: [],
});

const HIT: TributeStep = { kind: "hit", card: TWO_HEARTS, asker: 3, target: 1 };
const MISS: TributeStep = { kind: "miss", card: ACE_SPADES, asker: 3, target: 1 };

describe("tributeHeadline", () => {
  it("says who the King asks, for how many cards, and how many came in", () => {
    expect(tributeHeadline(shown("king", KING_ASKS), null)).toBe(
      "West (King) asks East (Joker) for a card — 0 of 2 received",
    );
  });

  it("names the Queen's ask of the 3rd", () => {
    expect(tributeHeadline(shown("queen", QUEEN_ASKS), null)).toBe(
      "North (Queen) asks South (3rd) for a card — 0 of 1 received",
    );
  });

  it("speaks to the viewer as the asker or the target", () => {
    expect(tributeHeadline(shown("king", KING_ASKS), 3)).toBe(
      "You (King) ask East (Joker) for a card — 0 of 2 received",
    );

    expect(tributeHeadline(shown("king", KING_ASKS), 1)).toBe(
      "West (King) asks you (Joker) for a card — 0 of 2 received",
    );
  });

  it("counts the cards received after a hit", () => {
    const after = { ...KING_ASKS, received: [TWO_HEARTS], capRemaining: 3 };

    expect(tributeHeadline(shown("king", after), null)).toBe(
      "West (King) asks East (Joker) for a card — 1 of 2 received",
    );
  });

  it("says how many cards go back once the asking is done", () => {
    const king = { ...KING_ASKS, received: [TWO_HEARTS, ACE_SPADES], phase: "return" as const };
    const queen = { ...QUEEN_ASKS, received: [TWO_HEARTS], phase: "return" as const };

    expect(tributeHeadline(shown("king", king), null)).toBe(
      "West (King) returns 2 cards to East (Joker)",
    );

    expect(tributeHeadline(shown("queen", queen), 0)).toBe(
      "You (Queen) return a card to South (3rd)",
    );
  });

  it("says the return is done once it's made", () => {
    const done = {
      ...QUEEN_ASKS,
      received: [TWO_HEARTS],
      phase: "return" as const,
      returnsRemaining: 0,
    };

    expect(tributeHeadline(shown("queen", done), null)).toBe(
      "North (Queen) returned a card to South (3rd)",
    );
  });
});

describe("tributeOutcome", () => {
  it("says the target handed over a hit", () => {
    expect(tributeOutcome(HIT, null)).toBe("Hit: East hands over 2♥");
    expect(tributeOutcome(HIT, 1)).toBe("Hit: you hand over 2♥");
  });

  it("says the target doesn't hold a miss", () => {
    expect(tributeOutcome(MISS, null)).toBe("Miss: East has no A♠");
    expect(tributeOutcome(MISS, 1)).toBe("Miss: you have no A♠");
  });
});

describe("lastTributeStep", () => {
  it("is a hit when a card came in", () => {
    const next = { ...KING_ASKS, received: [TWO_HEARTS], capRemaining: 3 };

    expect(lastTributeStep(shown("king", KING_ASKS), shown("king", next))).toEqual(HIT);
  });

  it("is a miss when an ask missed", () => {
    const next = { ...KING_ASKS, missed: [ACE_SPADES], capRemaining: 3 };

    expect(lastTributeStep(shown("king", KING_ASKS), shown("king", next))).toEqual(MISS);
  });

  it("is nothing across the King's and the Queen's tributes, or with no tribute", () => {
    const queenHit = { ...QUEEN_ASKS, received: [TWO_HEARTS] };

    expect(lastTributeStep(shown("king", KING_ASKS), shown("queen", queenHit))).toBeNull();
    expect(lastTributeStep(null, shown("king", KING_ASKS))).toBeNull();
    expect(lastTributeStep(shown("king", KING_ASKS), null)).toBeNull();
  });

  it("is nothing for a return", () => {
    const asked = { ...KING_ASKS, received: [TWO_HEARTS, ACE_SPADES], phase: "return" as const };
    const returned = { ...asked, returnsRemaining: 0 };

    expect(lastTributeStep(shown("king", asked), shown("king", returned))).toBeNull();
  });
});
