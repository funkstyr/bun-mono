import { describe, expect, test } from "vitest";

import type { StateSnapshotPayload } from "@projects/room-protocol/royalty";

import { nextDealExpected } from "./results-view";

type Occupant = StateSnapshotPayload["seats"][number]["occupant"];

const BOT: Occupant = { kind: "bot", strategy: "easy" };

function tableWith(
  occupants: readonly [Occupant, Occupant, Occupant, Occupant],
  waiting = 0,
): StateSnapshotPayload {
  const seat = (at: 0 | 1 | 2 | 3) => ({
    seat: at,
    occupant: occupants[at],
    cardCount: 0,
    finished: true,
    passed: false,
  });

  return {
    phase: "between_games",
    gameNumber: 1,
    turn: null,
    seats: [seat(0), seat(1), seat(2), seat(3)],
    top: null,
    lastPlayer: null,
    log: [],
    titles: { 0: "king", 1: "queen", 2: "third", 3: "joker" },
    mySeat: null,
    myHand: null,
    waiting,
  };
}

describe("nextDealExpected", () => {
  test("a Room with a Player in a Seat deals again", () => {
    const player: Occupant = { kind: "human", userId: "u1" };

    expect(nextDealExpected(tableWith([player, BOT, BOT, BOT]))).toBe(true);
  });

  test("a table of bots with someone queued deals again", () => {
    expect(nextDealExpected(tableWith([BOT, BOT, BOT, BOT], 1))).toBe(true);
  });

  test("a table of bots alone waits", () => {
    expect(nextDealExpected(tableWith([BOT, BOT, BOT, BOT]))).toBe(false);
  });
});
