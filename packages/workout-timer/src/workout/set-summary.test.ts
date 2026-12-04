import { expect, test } from "vitest";

import type { SavedSet } from "../schemas";
import { setSummary } from "./set-summary";

function savedSet(rounds: number, activeSec: number, restSec: number): SavedSet {
  return {
    id: "s1",
    name: "Tabata",
    createdAt: 0,
    updatedAt: 0,
    config: { rounds, prepSec: 10, activeSec, restSec },
  };
}

test("names which duration is active and which is rest", () => {
  expect(setSummary(savedSet(8, 20, 10))).toBe("8 rounds · 0:20 active / 0:10 rest");
});

test("a one-round set says round, not rounds", () => {
  expect(setSummary(savedSet(1, 90, 0))).toBe("1 round · 1:30 active / 0:00 rest");
});
