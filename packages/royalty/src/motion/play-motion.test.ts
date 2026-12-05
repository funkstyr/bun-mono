import { describe, expect, it } from "vitest";

import type { Hand } from "../engine";
import { motionNames, NO_NAMES, playMotion } from "./play-motion";
import type { TableMoment } from "./play-motion";

const PAIR_7: Hand = {
  type: "pair",
  cards: [
    { rank: 7, suit: "C" },
    { rank: 7, suit: "H" },
  ],
};

const SINGLE_K: Hand = { type: "single", cards: [{ rank: "K", suit: "S" }] };

const EMPTY: TableMoment = { inPlay: true, top: null, lastPlayer: null };

describe("playMotion", () => {
  it("flies your play from your hand", () => {
    const next: TableMoment = { inPlay: true, top: PAIR_7, lastPlayer: 2 };

    expect(playMotion(EMPTY, next, 2)).toEqual({
      kind: "play",
      seat: 2,
      cards: ["7C", "7H"],
      fromHand: true,
    });
  });

  it("brings an opponent's play from their Seat", () => {
    const prev: TableMoment = { inPlay: true, top: PAIR_7, lastPlayer: 2 };
    const next: TableMoment = { inPlay: true, top: SINGLE_K, lastPlayer: 3 };

    expect(playMotion(prev, next, 2)).toEqual({
      kind: "play",
      seat: 3,
      cards: ["KS"],
      fromHand: false,
    });
  });

  it("brings every play from a Seat for a Spectator", () => {
    const next: TableMoment = { inPlay: true, top: SINGLE_K, lastPlayer: 0 };

    expect(playMotion(EMPTY, next, null)).toMatchObject({ seat: 0, fromHand: false });
  });

  it("clears the Trick back to its winner on a new lead", () => {
    const prev: TableMoment = { inPlay: true, top: SINGLE_K, lastPlayer: 1 };

    expect(playMotion(prev, EMPTY, 2)).toEqual({ kind: "clear", seat: 1 });
  });

  it("moves nothing on a pass, which leaves the top Hand where it is", () => {
    const prev: TableMoment = { inPlay: true, top: SINGLE_K, lastPlayer: 1 };

    expect(playMotion(prev, { ...prev }, 2)).toBeNull();
  });

  it("moves nothing when a Game ends", () => {
    const next: TableMoment = { inPlay: false, top: SINGLE_K, lastPlayer: 1 };

    expect(playMotion(EMPTY, next, 2)).toBeNull();
  });

  it("moves nothing when a new Game is dealt", () => {
    const prev: TableMoment = { inPlay: false, top: SINGLE_K, lastPlayer: 1 };

    expect(playMotion(prev, EMPTY, 2)).toBeNull();
  });
});

describe("motionNames", () => {
  it("names the played cards in your fan, then on the Table", () => {
    const motion = playMotion(EMPTY, { inPlay: true, top: PAIR_7, lastPlayer: 2 }, 2);

    expect(motion).not.toBeNull();
    expect(motionNames(motion!, "before")).toEqual({
      ...NO_NAMES,
      fanCards: new Set(["7C", "7H"]),
    });
    expect(motionNames(motion!, "after")).toEqual({ ...NO_NAMES, topCards: true });
  });

  it("names an opponent's Seat, then the Hand on the Table", () => {
    const motion = playMotion(EMPTY, { inPlay: true, top: SINGLE_K, lastPlayer: 3 }, 2);

    expect(motionNames(motion!, "before")).toEqual({ ...NO_NAMES, seatStack: 3 });
    expect(motionNames(motion!, "after")).toEqual({ ...NO_NAMES, topRow: 3 });
  });

  it("names the cleared Hand on the Table, then the winner's Seat", () => {
    const motion = { kind: "clear", seat: 1 } as const;

    expect(motionNames(motion, "before")).toEqual({ ...NO_NAMES, topRow: 1 });
    expect(motionNames(motion, "after")).toEqual({ ...NO_NAMES, seatStack: 1 });
  });
});
