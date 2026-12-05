import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";

import type { TributeState } from "../engine";
import type { TributeStep } from "./tribute-banner";
import type { ShownTribute } from "./tribute-bundle";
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

const HIT: TributeStep = { kind: "hit", card: { rank: "2", suit: "H" }, asker: 0, target: 3 };

const VIEW: ShownTribute = { role: "king", current: KING_ASKS, askerHand: [], targetHand: [] };

test("says who asks whom and how many cards came in, as a meter of cards received", () => {
  render(<TributeStatus tribute={VIEW} humanSeat={null} last={null} />);

  const sentence = "North (King) asks West (Joker) for a card — 1 of 2 received";

  expect(screen.getByText("King tribute")).toBeTruthy();
  expect(screen.getByText(sentence)).toBeTruthy();

  const meter = screen.getByRole("meter");

  expect(meter.getAttribute("aria-label")).toBe(`King tribute: ${sentence}`);
  expect(meter.getAttribute("aria-valuenow")).toBe("1");
});

test("says how the latest ask went", () => {
  render(<TributeStatus tribute={VIEW} humanSeat={3} last={HIT} />);

  expect(screen.getByText("Hit: you hand over 2♥")).toBeTruthy();
});
