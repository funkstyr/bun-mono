import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

import type { Card } from "../engine";
import { ReturnSelector } from "./return-selector";

afterEach(cleanup);

const THREE_CLUBS: Card = { rank: 3, suit: "C" };
const FOUR_DIAMONDS: Card = { rank: 4, suit: "D" };

// Just handed over by the target: not yours to give back.
const TWO_HEARTS: Card = { rank: "2", suit: "H" };

const HAND: ReadonlyArray<Card> = [THREE_CLUBS, FOUR_DIAMONDS, TWO_HEARTS];
const RETURNABLE: ReadonlyArray<Card> = [THREE_CLUBS, FOUR_DIAMONDS];

function renderReturn(returnsRemaining: number) {
  const onReturn = vi.fn<(cards: ReadonlyArray<Card>) => void>();

  render(
    <ReturnSelector
      hand={HAND}
      returnable={RETURNABLE}
      target={3}
      returnsRemaining={returnsRemaining}
      onReturn={onReturn}
    />,
  );

  return onReturn;
}

function option(name: RegExp) {
  return screen.getByRole("option", { name });
}

test("names the Seat the cards go back to by position", () => {
  renderReturn(2);

  expect(
    screen.getByRole("listbox", { name: "Cards to return to West: pick 2 cards" }),
  ).toBeTruthy();
});

test("the King returns 2 cards picked from the fan", () => {
  const onReturn = renderReturn(2);
  const submit = screen.getByRole("button", { name: "Return 2" });

  fireEvent.click(option(/^3/));
  fireEvent.click(submit);

  expect(onReturn).not.toHaveBeenCalled();

  fireEvent.click(option(/^4/));
  fireEvent.click(submit);

  expect(onReturn).toHaveBeenCalledExactlyOnceWith([THREE_CLUBS, FOUR_DIAMONDS]);
});

test("the Queen returns 1 card", () => {
  const onReturn = renderReturn(1);

  expect(
    screen.getByRole("listbox", { name: "Cards to return to West: pick 1 card" }),
  ).toBeTruthy();

  fireEvent.click(option(/^4/));
  fireEvent.click(screen.getByRole("button", { name: "Return 1" }));

  expect(onReturn).toHaveBeenCalledExactlyOnceWith([FOUR_DIAMONDS]);
});

test("a card just received can't be given back", () => {
  renderReturn(1);

  expect(option(/^2/).getAttribute("aria-disabled")).toBe("true");
});
