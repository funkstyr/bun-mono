import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import type { StateSnapshotPayload } from "@projects/room-protocol/royalty";

import { ROOM_BETWEEN_GAMES_MS } from "../engine";
import { RoomResults } from "./room-results";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "performance"] });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const PLAYER = { kind: "human", userId: "u1" } as const;
const BOT = { kind: "bot", strategy: "easy" } as const;

function seat(at: 0 | 1 | 2 | 3): StateSnapshotPayload["seats"][number] {
  return {
    seat: at,
    occupant: at === 0 ? PLAYER : BOT,
    cardCount: 0,
    finished: true,
    passed: false,
  };
}

function decidedTable(
  phase: StateSnapshotPayload["phase"] = "between_games",
): StateSnapshotPayload {
  return {
    phase,
    gameNumber: 1,
    turn: null,
    seats: [seat(0), seat(1), seat(2), seat(3)],
    top: null,
    lastPlayer: null,
    log: [],
    titles: { 0: "king", 1: "queen", 2: "third", 3: "joker" },
    mySeat: 0,
    myHand: null,
    waiting: 0,
  };
}

function countdown(): number {
  const bar = within(screen.getByRole("dialog", { name: "Game over" })).getByRole("progressbar", {
    name: "Next Game starting…",
  });

  return Number(bar.getAttribute("aria-valuenow"));
}

function advance(ms: number): void {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

test("the countdown runs over the Room's whole pause before the next deal", () => {
  render(<RoomResults table={decidedTable()} />);

  expect(countdown()).toBe(0);

  advance(ROOM_BETWEEN_GAMES_MS / 2);

  expect(countdown()).toBe(50);

  advance(ROOM_BETWEEN_GAMES_MS / 2 - 200);

  expect(countdown()).toBeLessThan(100);

  advance(200);

  expect(countdown()).toBe(100);
});

test("a Player closes the results early and brings them back", () => {
  render(<RoomResults table={decidedTable()} />);

  fireEvent.click(
    within(screen.getByRole("dialog", { name: "Game over" })).getByRole("button", {
      name: "Close",
    }),
  );
  advance(500);

  expect(screen.queryByRole("dialog", { name: "Game over" })).toBeNull();
  expect(screen.getByText("Next Game starting…")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Results" }));
  advance(500);

  expect(screen.getByRole("dialog", { name: "Game over" })).toBeTruthy();
});

test("the deal closes the results", () => {
  const { rerender } = render(<RoomResults table={decidedTable()} />);

  rerender(<RoomResults table={decidedTable("tribute")} />);
  advance(500);

  expect(screen.queryByRole("dialog", { name: "Game over" })).toBeNull();
});
