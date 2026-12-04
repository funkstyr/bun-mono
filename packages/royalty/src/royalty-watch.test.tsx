import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";

import { createAgent } from "@projects/core-ui/ui-agent";

import { RoyaltyWatch } from "./royalty-watch";

const agent = createAgent();

afterEach(() => {
  cleanup();
  localStorage.clear();
  window.history.replaceState(null, "", "/");
});

test("watching deals a Game at once: four bot Seats, each named by position", async () => {
  render(<RoyaltyWatch />);

  expect(await screen.findByText("Game 1")).toBeTruthy();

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
