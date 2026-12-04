import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { createAgent } from "@projects/core-ui/ui-agent";

import { seedMathRandom } from "./_test-utils";
import { RoyaltyWatch } from "./royalty-watch";

const agent = createAgent();

// Frozen timers and a seeded deal: no bot moves while the test reads the
// table, and the same table every run, so it (and the coverage it records) is
// the same on every machine.
beforeEach(() => {
  vi.useFakeTimers();
  seedMathRandom(1);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  localStorage.clear();
  window.history.replaceState(null, "", "/");
});

test("watching deals a Game at once: four bot Seats, each named by position", () => {
  render(<RoyaltyWatch />);

  expect(screen.getByText("Game 1")).toBeTruthy();

  const seats = agent
    .snapshot()
    .filter((entry) => entry.component === "meter")
    .map((entry) => entry.label?.split(",")[0]);

  expect(seats).toEqual(["North", "East", "South", "West"]);
  expect(screen.getByText("Play log")).toBeTruthy();
});

test("?sim swaps the table for the simulation panel", () => {
  window.history.replaceState(null, "", "/?sim=1");

  render(<RoyaltyWatch />);

  expect(screen.queryByText("Royalty — Watch")).toBeNull();
});
