import { describe, expect, it } from "vitest";

import type { TributeStep } from "../tribute/tribute-banner";
import { tributeNames } from "./tribute-motion";

// West asks East and East hands over 2♥.
const HIT: TributeStep = { kind: "hit", card: { rank: "2", suit: "H" }, asker: 3, target: 1 };

describe("tributeNames", () => {
  it("names the card on the target's Seat before the hit and the asker's after", () => {
    expect(tributeNames(HIT, "before", null)).toEqual({
      fanCard: null,
      seatCard: { seat: 1, card: "2H" },
    });

    expect(tributeNames(HIT, "after", null)).toEqual({
      fanCard: null,
      seatCard: { seat: 3, card: "2H" },
    });
  });

  it("names the card in your fan when you're the one handing it over", () => {
    expect(tributeNames(HIT, "before", 1)).toEqual({ fanCard: "2H", seatCard: null });
    expect(tributeNames(HIT, "after", 1)).toEqual({
      fanCard: null,
      seatCard: { seat: 3, card: "2H" },
    });
  });

  it("lands the card in your fan when you're the asker", () => {
    expect(tributeNames(HIT, "after", 3)).toEqual({ fanCard: "2H", seatCard: null });
  });
});
