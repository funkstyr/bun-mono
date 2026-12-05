import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

import type { Seat, Title } from "../engine";
import { SoloResults } from "./solo-results";

afterEach(cleanup);

const TITLES: Record<Seat, Title> = { 0: "queen", 1: "joker", 2: "king", 3: "third" };

function results(): HTMLElement {
  return screen.getByRole("dialog", { name: "Game over" });
}

test("opens at the end of a Game with every place and the next Tribute", () => {
  render(<SoloResults titles={TITLES} humanSeat={2} decided onNextGame={vi.fn<() => void>()} />);

  const sheet = results();

  expect(within(sheet).getByRole("list", { name: "Places" }).textContent).toBe(
    "SYouKingNNorthQueenWWest3rdEEastJoker",
  );
  expect(within(sheet).getByText("Next game: you ask East (Joker) for 2 cards")).toBeTruthy();
  expect(screen.queryByTestId("king-confetti")).not.toBeNull();
});

test("celebrates only the viewer's own King finish", () => {
  render(<SoloResults titles={TITLES} humanSeat={3} decided onNextGame={vi.fn<() => void>()} />);

  expect(within(results()).getByText("You finished 3rd. On to the next one.")).toBeTruthy();
  expect(screen.queryByTestId("king-confetti")).toBeNull();
  expect(screen.queryByTestId("queen-sparkle")).toBeNull();
});

test("Next game is its main action", () => {
  const onNextGame = vi.fn<() => void>();

  render(<SoloResults titles={TITLES} humanSeat={0} decided onNextGame={onNextGame} />);

  fireEvent.click(within(results()).getByRole("button", { name: "Next game" }));

  expect(onNextGame).toHaveBeenCalledOnce();
});

test("closed, it leaves Next game and the way back to the results", () => {
  const onNextGame = vi.fn<() => void>();

  render(<SoloResults titles={TITLES} humanSeat={0} decided onNextGame={onNextGame} />);

  fireEvent.click(within(results()).getByRole("button", { name: "Close" }));

  expect(screen.queryByRole("dialog")).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "Next game" }));

  expect(onNextGame).toHaveBeenCalledOnce();

  fireEvent.click(screen.getByRole("button", { name: "Results" }));

  expect(results()).toBeTruthy();
});

test("closes once the next Game's Tribute opens", () => {
  const { rerender } = render(
    <SoloResults titles={TITLES} humanSeat={0} decided onNextGame={vi.fn<() => void>()} />,
  );

  rerender(
    <SoloResults titles={TITLES} humanSeat={0} decided={false} onNextGame={vi.fn<() => void>()} />,
  );

  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.queryByRole("button", { name: "Next game" })).toBeNull();
});
