import { cleanup, fireEvent, render, screen } from "@testing-library/react";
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
  expect(screen.getByRole("button", { name: /^Play log/ })).toBeTruthy();
});

test("the Table sits in the phone layout: a dock with only the ticker, the log beside", () => {
  const { container } = render(<RoyaltyWatch />);

  const dock = container.querySelector("[data-royalty-dock]");

  expect(container.querySelector("[data-royalty-table]")).not.toBeNull();
  expect(dock?.querySelector("[role=listbox]")).toBeNull();
  expect(dock?.querySelectorAll("button")).toHaveLength(1);
  expect(dock?.textContent).toMatch(/^Log/);
  expect(screen.getByRole("complementary")).toBeTruthy();
});

test("Restart is a Game action and deals a new watch session", () => {
  render(<RoyaltyWatch />);

  expect(screen.queryByRole("button", { name: "Restart" })).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "Game actions" }));
  fireEvent.click(screen.getByRole("menuitem", { name: "Restart" }));

  expect(screen.getByText("Game 1")).toBeTruthy();
  expect(screen.getByRole("heading", { level: 1, name: "Royalty — Watch" })).toBeTruthy();
});

test("?sim swaps the table for the simulation panel", () => {
  window.history.replaceState(null, "", "/?sim=1");

  render(<RoyaltyWatch />);

  expect(screen.queryByText("Royalty — Watch")).toBeNull();
});
