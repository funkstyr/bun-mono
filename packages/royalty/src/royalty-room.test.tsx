import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";

import { createAgent } from "@projects/core-ui/ui-agent";
import type { StateSnapshotPayload } from "@projects/room-protocol/royalty";

import { RoyaltyRoom } from "./royalty-room";

const agent = createAgent();

afterEach(cleanup);

const BOT = { kind: "bot", strategy: "hard" } as const;

function table(overrides: Partial<StateSnapshotPayload> = {}): StateSnapshotPayload {
  return {
    phase: "playing",
    gameNumber: 3,
    turn: 2,
    seats: [
      { seat: 0, occupant: BOT, cardCount: 12, finished: false, passed: false },
      { seat: 1, occupant: BOT, cardCount: 13, finished: false, passed: true },
      { seat: 2, occupant: BOT, cardCount: 13, finished: false, passed: false },
      { seat: 3, occupant: BOT, cardCount: 13, finished: false, passed: false },
    ],
    top: { type: "single", cards: [{ rank: 7, suit: "H" }] },
    lastPlayer: 0,
    log: [
      {
        tick: 0,
        seat: 0,
        action: "play",
        hand: { type: "single", cards: [{ rank: 7, suit: "H" }] },
      },
      { tick: 1, seat: 1, action: "pass" },
    ],
    titles: null,
    mySeat: null,
    myHand: null,
    ...overrides,
  };
}

function meters() {
  return agent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component === "meter")
    .map((entry) => ({ label: entry.label, value: entry.value }));
}

test("an agent reads all four seats' card counts and whose turn it is", async () => {
  render(<RoyaltyRoom table={table()} connection="open" />);

  await screen.findByText("Game 3");

  expect(meters()).toEqual([
    { label: "Seat 0", value: 12 },
    { label: "Seat 1, passed", value: 13 },
    { label: "Seat 2, their turn", value: 13 },
    { label: "Seat 3", value: 13 },
  ]);
});

test("shows the hand to beat and the play log", async () => {
  render(<RoyaltyRoom table={table()} connection="open" />);

  expect(await screen.findByText("Top — Seat 0")).toBeTruthy();
  expect(screen.getByRole("button", { name: /Play log/ }).textContent).toContain("(2)");
});

test("names each seat's Title once a Game is decided", async () => {
  const decided = table({
    phase: "between_games",
    turn: null,
    titles: { 0: "king", 1: "queen", 2: "third", 3: "joker" },
  });

  render(<RoyaltyRoom table={decided} connection="open" />);

  await screen.findByText("Game 3");

  expect(meters().map((m) => m.label)).toEqual([
    "Seat 0, King",
    "Seat 1, Queen, passed",
    "Seat 2, 3rd",
    "Seat 3, Joker",
  ]);
  expect(screen.getByText("Next Game starting…")).toBeTruthy();
});

test("waits for the table before the first snapshot or deal", () => {
  const { rerender } = render(<RoyaltyRoom table={null} connection="connecting" />);

  expect(screen.getByText("Connecting to the table…")).toBeTruthy();

  rerender(<RoyaltyRoom table={table({ phase: "waiting", gameNumber: 0 })} connection="open" />);

  expect(screen.getByText("Dealing the first Game…")).toBeTruthy();
});

test("says so when the connection drops", () => {
  render(<RoyaltyRoom table={table()} connection="closed" />);

  expect(screen.getByRole("status").textContent).toContain("Reconnecting");
});
