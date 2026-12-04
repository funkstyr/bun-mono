import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

import { EndGameOverlay } from "./end-game-overlay";
import type { Seat, Title } from "./engine";

afterEach(cleanup);

const TITLES: Record<Seat, Title> = { 0: "queen", 1: "joker", 2: "king", 3: "third" };

test("lists every Seat by name with its Title, the viewer's own as You", () => {
  render(<EndGameOverlay titles={TITLES} humanSeat={2} onRestart={vi.fn<() => void>()} />);

  const rows = within(screen.getByRole("dialog"))
    .getAllByRole("listitem")
    .map((row) => row.textContent);

  expect(rows).toEqual(["NNorthQueen", "EEastJoker", "SYouKing", "WWest3rd"]);
});

test("consoles a Joker and restarts from its one button", () => {
  const onRestart = vi.fn<() => void>();

  render(<EndGameOverlay titles={TITLES} humanSeat={1} onRestart={onRestart} />);

  expect(screen.getByText("Joker — better luck next round")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Restart" }));

  expect(onRestart).toHaveBeenCalledOnce();
});
