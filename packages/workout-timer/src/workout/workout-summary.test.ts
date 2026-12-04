import { expect, test } from "vitest";

import { workoutSummary } from "./workout-summary";

test("counts sets and passes and rounds the length to whole seconds", () => {
  expect(workoutSummary({ setCount: 3, repeats: 2, durationMs: 754_400 })).toBe(
    "3 sets · 2 passes · ~12:34",
  );
});

test("one set and one pass read in the singular", () => {
  expect(workoutSummary({ setCount: 1, repeats: 1, durationMs: 60_000 })).toBe(
    "1 set · 1 pass · ~1:00",
  );
});
