import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

import type { Card } from "../engine";
import { CardGrid } from "./card-grid";

afterEach(cleanup);

const ACE_OF_HEARTS: Card = { rank: "A", suit: "H" };
const KING_OF_DIAMONDS: Card = { rank: "K", suit: "D" };
const TWO_OF_SPADES: Card = { rank: "2", suit: "S" };

const ASKER_HAND: ReadonlyArray<Card> = [TWO_OF_SPADES];
const MISSED: ReadonlyArray<Card> = [KING_OF_DIAMONDS];
const RECEIVED: ReadonlyArray<Card> = [ACE_OF_HEARTS];

function renderGrid(onPick = vi.fn<(card: Card) => void>()) {
  render(
    <CardGrid
      askerHand={ASKER_HAND}
      missed={MISSED}
      received={RECEIVED}
      interactive
      onPick={onPick}
      viewerIsTarget={false}
    />,
  );

  return onPick;
}

test("names received, missed and the asker's own cards, and offers the rest", () => {
  renderGrid();

  expect(screen.getAllByRole("button")).toHaveLength(52);
  expect(screen.getByRole("button", { name: /^A.*received$/ })).toBeTruthy();
  expect(screen.getByRole("button", { name: /^K.*missed$/ })).toBeTruthy();
  expect(screen.getByRole("button", { name: /^2.*in the asker's hand$/ })).toBeTruthy();
});

test("asking picks an open card; received, missed and held cards can't be asked for", () => {
  const onPick = renderGrid();

  for (const name of [/received$/, /missed$/, /in the asker's hand$/]) {
    fireEvent.click(screen.getByRole("button", { name }));
  }

  expect(onPick).not.toHaveBeenCalled();

  fireEvent.click(screen.getAllByRole("button", { name: /^Ask for / })[0]!);

  expect(onPick).toHaveBeenCalledOnce();
});

// The received cell's light-green fill stays light in dark mode, so its red suit must not
// switch to the dark theme's lighter red.
test("a received red card stays red-700 in both themes; an open one follows the theme", () => {
  renderGrid();

  const received = screen.getByRole("button", { name: /^A.*received$/ });
  const open = screen.getByRole("button", { name: /^Ask for Q.*(♥|hearts)/i });

  expect(received.className).toContain("text-red-700");
  expect(received.className).not.toContain("dark:text-red-400");
  expect(open.className).toContain("dark:text-red-400");
});
