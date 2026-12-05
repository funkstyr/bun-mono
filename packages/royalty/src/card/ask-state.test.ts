import { describe, expect, it } from "vitest";

import type { Card } from "../engine";
import { askStates, rankAllKnown } from "./ask-state";

const TWO_SPADES: Card = { rank: "2", suit: "S" };
const KING_DIAMONDS: Card = { rank: "K", suit: "D" };
const ACE_HEARTS: Card = { rank: "A", suit: "H" };

const STATES = askStates({
  askerHand: [TWO_SPADES, { rank: "2", suit: "C" }, { rank: "2", suit: "D" }],
  missed: [KING_DIAMONDS, { rank: "2", suit: "H" }],
  received: [ACE_HEARTS],
});

describe("askStates", () => {
  it("tells a card the asker received, missed, holds or may still ask for", () => {
    expect(STATES(ACE_HEARTS)).toBe("received");
    expect(STATES(KING_DIAMONDS)).toBe("missed");
    expect(STATES(TWO_SPADES)).toBe("held");
    expect(STATES({ rank: "Q", suit: "H" })).toBe("open");
  });

  it("counts a received card as received even once it's in the asker's hand", () => {
    const states = askStates({ askerHand: [ACE_HEARTS], missed: [], received: [ACE_HEARTS] });

    expect(states(ACE_HEARTS)).toBe("received");
  });
});

describe("rankAllKnown", () => {
  it("is true when no suit of the rank is left to ask for", () => {
    expect(rankAllKnown(STATES, "2")).toBe(true);
  });

  it("is false while any suit of the rank is open", () => {
    expect(rankAllKnown(STATES, "K")).toBe(false);
  });
});
