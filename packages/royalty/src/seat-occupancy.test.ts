import { describe, expect, it } from "vitest";

import { allBotOccupancy, findHumanSeat } from "./seat-occupancy";
import type { Occupancy } from "./seat-occupancy";

describe("seat occupancy", () => {
  it("a new Room's four seats are all hard bots", () => {
    expect(allBotOccupancy()).toEqual([
      { kind: "bot", strategy: "hard" },
      { kind: "bot", strategy: "hard" },
      { kind: "bot", strategy: "hard" },
      { kind: "bot", strategy: "hard" },
    ]);
  });

  it("an all-bot table has no human seat for anyone", () => {
    expect(findHumanSeat(allBotOccupancy(), "alice")).toBeNull();
  });

  it("finds the seat a human holds", () => {
    const occupancy: Occupancy = [
      { kind: "bot", strategy: "hard" },
      { kind: "bot", strategy: "hard" },
      { kind: "human", userId: "alice" },
      { kind: "bot", strategy: "easy" },
    ];

    expect(findHumanSeat(occupancy, "alice")).toBe(2);
    expect(findHumanSeat(occupancy, "bob")).toBeNull();
  });
});
