import { describe, expect, it } from "vitest";

import type { StateSnapshotPayload } from "@projects/room-protocol/royalty";

import { dealGame } from "../engine";
import { roomMoment, soloMoment } from "./table-moments";

const SEVEN: StateSnapshotPayload["top"] = { type: "single", cards: [{ rank: 7, suit: "H" }] };

function table(phase: StateSnapshotPayload["phase"]): StateSnapshotPayload {
  return {
    phase,
    gameNumber: 1,
    turn: 1,
    seats: [],
    top: SEVEN,
    lastPlayer: 0,
    log: [],
    titles: null,
    mySeat: null,
    myHand: null,
  };
}

describe("soloMoment", () => {
  it("is in play from the deal, on an empty Table", () => {
    expect(soloMoment(dealGame(1, 0))).toEqual({ inPlay: true, top: null, lastPlayer: null });
  });

  it("is not in play without a Game", () => {
    expect(soloMoment(null).inPlay).toBe(false);
  });
});

describe("roomMoment", () => {
  it("is in play while the Room plays a Game", () => {
    expect(roomMoment(table("playing"))).toEqual({ inPlay: true, top: SEVEN, lastPlayer: 0 });
  });

  it("is not in play between Games", () => {
    expect(roomMoment(table("between_games")).inPlay).toBe(false);
  });
});
