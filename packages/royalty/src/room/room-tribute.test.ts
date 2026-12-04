import { describe, expect, it } from "vitest";

import type { StateSnapshotPayload } from "@projects/room-protocol/royalty";

import { roomTributeView } from "./room-tribute";

type TributeTable = NonNullable<StateSnapshotPayload["tribute"]>;

const TWO_HEARTS = { rank: "2", suit: "H" } as const;
const ACE_SPADES = { rank: "A", suit: "S" } as const;
const THREE_CLUBS = { rank: 3, suit: "C" } as const;

function seat(n: 0 | 1 | 2 | 3): StateSnapshotPayload["seats"][number] {
  return {
    seat: n,
    occupant: { kind: "bot", strategy: "hard" },
    cardCount: 13,
    finished: false,
    passed: false,
  };
}

function tributeTable(
  mySeat: StateSnapshotPayload["mySeat"],
  overrides: Partial<TributeTable> = {},
): StateSnapshotPayload {
  return {
    phase: "tribute",
    gameNumber: 1,
    turn: null,
    seats: [seat(0), seat(1), seat(2), seat(3)],
    top: null,
    lastPlayer: null,
    log: [],
    titles: { 0: "king", 1: "queen", 2: "third", 3: "joker" },
    mySeat,
    myHand: mySeat === null ? null : [THREE_CLUBS, TWO_HEARTS],
    tribute: {
      role: "king",
      whoseAsk: 0,
      target: 3,
      step: "ask",
      asksUsed: 2,
      askCap: 4,
      cardsToReceive: 2,
      returnsRemaining: 2,
      previousAttempts: [
        { ...ACE_SPADES, hit: false },
        { ...TWO_HEARTS, hit: true },
      ],
      ...overrides,
    },
  };
}

describe("roomTributeView", () => {
  it("is null outside the tribute phase", () => {
    expect(roomTributeView({ ...tributeTable(null), phase: "playing", tribute: null })).toBeNull();
  });

  it("splits the public attempts into hits and misses, with the asks left", () => {
    const view = roomTributeView(tributeTable(null))!;

    expect(view.role).toBe("king");
    expect(view.current).toMatchObject({
      asker: 0,
      target: 3,
      phase: "ask",
      capRemaining: 2,
      received: [TWO_HEARTS],
      missed: [ACE_SPADES],
    });
  });

  it("the asker's grid dims their own cards, not the ones they just received", () => {
    const view = roomTributeView(tributeTable(0))!;

    expect(view.askerHand).toEqual([THREE_CLUBS]);
    expect(view.targetHand).toEqual([]);
  });

  it("the target sees their own hand; anyone else sees no cards", () => {
    expect(roomTributeView(tributeTable(3))!.targetHand).toEqual([THREE_CLUBS, TWO_HEARTS]);
    expect(roomTributeView(tributeTable(1))).toMatchObject({ askerHand: [], targetHand: [] });
  });
});
