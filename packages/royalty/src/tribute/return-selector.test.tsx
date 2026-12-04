import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";

import type { Card } from "../engine";
import { ReturnSelector } from "./return-selector";

afterEach(cleanup);

const HAND: ReadonlyArray<Card> = [
  { rank: "3", suit: "C" },
  { rank: "4", suit: "D" },
];

function ignore(): void {}

test("names the Seat the cards go back to by position", () => {
  render(<ReturnSelector hand={HAND} target={3} returnsRemaining={2} onReturn={ignore} />);

  expect(
    screen.getByRole("listbox", { name: "Cards to return to West: pick 2 cards" }),
  ).toBeTruthy();
});

test("asks for one card when one return is left", () => {
  render(<ReturnSelector hand={HAND} target={0} returnsRemaining={1} onReturn={ignore} />);

  expect(
    screen.getByRole("listbox", { name: "Cards to return to North: pick 1 card" }),
  ).toBeTruthy();
});
