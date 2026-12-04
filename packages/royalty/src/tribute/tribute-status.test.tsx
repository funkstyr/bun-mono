import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";

import type { TributeState } from "../engine";
import type { TributeView } from "../use-game";
import { TributeStatus } from "./tribute-status";

afterEach(cleanup);

const KING_ASKS: TributeState = {
  asker: 0,
  target: 3,
  cardsToReceive: 2,
  capRemaining: 3,
  received: [{ rank: "2", suit: "H" }],
  missed: [],
  returned: [],
  phase: "ask",
  returnsRemaining: 2,
};

const QUEEN_RETURNS: TributeState = {
  ...KING_ASKS,
  asker: 1,
  target: 2,
  cardsToReceive: 1,
  received: [{ rank: "A", suit: "S" }],
  phase: "return",
  returnsRemaining: 1,
};

function view(current: TributeState, role: TributeView["role"]): TributeView {
  return {
    king: KING_ASKS,
    queen: QUEEN_RETURNS,
    current,
    role,
    askerHand: [],
    targetHand: [],
  };
}

test("names who asks whom by Seat name and how many cards have come in", () => {
  render(<TributeStatus tribute={view(KING_ASKS, "king")} humanSeat={null} />);

  expect(screen.getByText("Asker: North → Target: West")).toBeTruthy();
  expect(screen.getByText("Asking — 1/2 received")).toBeTruthy();

  expect(screen.getByRole("meter").getAttribute("aria-label")).toBe(
    "King tribute: North asks West. Asking — 1/2 received",
  );
});

test("calls the viewer's own Seat You and counts the cards left to return", () => {
  render(<TributeStatus tribute={view(QUEEN_RETURNS, "queen")} humanSeat={2} />);

  expect(screen.getByText("Asker: East → Target: You")).toBeTruthy();
  expect(screen.getByText("Returning — 1 card")).toBeTruthy();
});

test("says Complete once every return is made", () => {
  const done = { ...QUEEN_RETURNS, returnsRemaining: 0 };

  render(<TributeStatus tribute={view(done, "queen")} humanSeat={null} />);

  expect(screen.getByText("Complete")).toBeTruthy();
});
