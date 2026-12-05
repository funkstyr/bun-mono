import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

import type { Card, TributeState } from "../engine";
import { AskPicker } from "./ask-picker";

afterEach(cleanup);

const KING_ASKS: TributeState = {
  asker: 0,
  target: 3,
  cardsToReceive: 2,
  capRemaining: 4,
  received: [],
  missed: [{ rank: "K", suit: "H" }],
  returned: [],
  phase: "ask",
  returnsRemaining: 2,
};

// You hold three 2s and missed the fourth: no 2 is worth an ask.
const HAND: ReadonlyArray<Card> = [
  { rank: "2", suit: "C" },
  { rank: "2", suit: "S" },
  { rank: "2", suit: "D" },
  { rank: "K", suit: "S" },
];

const ALL_TWOS_KNOWN: TributeState = { ...KING_ASKS, missed: [{ rank: "2", suit: "H" }] };

function renderPicker(current: TributeState = KING_ASKS) {
  const onAsk = vi.fn<(card: Card) => void>();

  render(<AskPicker current={current} askerHand={HAND} onAsk={onAsk} />);

  return onAsk;
}

test("names any card in two taps: a rank, then a suit", () => {
  const onAsk = renderPicker();

  expect(screen.getByRole("group", { name: "Rank to ask for" }).children).toHaveLength(13);

  fireEvent.click(screen.getByRole("button", { name: "A" }));
  fireEvent.click(screen.getByRole("button", { name: "Ask for A♥" }));

  expect(onAsk).toHaveBeenCalledExactlyOnceWith({ rank: "A", suit: "H" });
  expect(screen.getByRole("group", { name: "Rank to ask for" })).toBeTruthy();
});

test("crosses out the suits you hold or missed", () => {
  const onAsk = renderPicker();

  fireEvent.click(screen.getByRole("button", { name: "K" }));

  const held = screen.getByRole("button", { name: "K♠ in your hand" });
  const missed = screen.getByRole("button", { name: "K♥ missed" });

  fireEvent.click(held);
  fireEvent.click(missed);

  expect(onAsk).not.toHaveBeenCalled();
  expect(held.className).toContain("line-through");
  expect(screen.getAllByRole("button", { name: /^Ask for K/ })).toHaveLength(2);
});

test("crosses out a rank with no suit left to ask for", () => {
  renderPicker(ALL_TWOS_KNOWN);

  const twos = screen.getByRole("button", { name: /^2\s*\(all known\)$/ });

  expect(twos.getAttribute("aria-disabled") ?? twos.getAttribute("disabled")).not.toBeNull();
});

test("counts the King's asks left and the cards received", () => {
  renderPicker();

  expect(screen.getByText("4 asks left · 0 of 2 received")).toBeTruthy();
});

test("counts the Queen's asks, and stops asking once they're used up", () => {
  const onAsk = renderPicker({ ...KING_ASKS, cardsToReceive: 1, capRemaining: 0 });

  expect(screen.getByText("0 asks left · 0 of 1 received")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "A" }));

  expect(onAsk).not.toHaveBeenCalled();
  expect(screen.queryByRole("group", { name: /^Suit of/ })).toBeNull();
});

test("Change rank goes back to the ranks", () => {
  renderPicker();

  fireEvent.click(screen.getByRole("button", { name: "Q" }));
  fireEvent.click(screen.getByRole("button", { name: "Change rank" }));

  expect(screen.getByRole("group", { name: "Rank to ask for" })).toBeTruthy();
});
