import { describe, expect, it } from "vitest";

import type { StateSnapshotPayload } from "@projects/room-protocol/royalty";

import { dealGame } from "../engine";
import type { GameState } from "../engine";
import { roomTurnMoment, soloTurnMoment, vibrationCue } from "./vibration-cue";
import type { TurnMoment } from "./vibration-cue";

const playing = (turn: TurnMoment["turn"]): TurnMoment => ({ phase: "playing", turn });

const OVER: TurnMoment = { phase: "over", turn: null };

const BETWEEN: TurnMoment = { phase: "other", turn: null };

describe("vibrationCue", () => {
  it("cues your turn when the turn passes to your Seat", () => {
    expect(vibrationCue(playing(1), playing(2), 2)).toBe("your-turn");
  });

  it("cues your turn when a Game is dealt with you to lead", () => {
    expect(vibrationCue(BETWEEN, playing(2), 2)).toBe("your-turn");
  });

  it("stays quiet while the turn stays yours or is someone else's", () => {
    expect(vibrationCue(playing(2), playing(2), 2)).toBeNull();
    expect(vibrationCue(playing(2), playing(3), 2)).toBeNull();
  });

  it("cues the end of a Game once, when it ends", () => {
    expect(vibrationCue(playing(1), OVER, 2)).toBe("game-end");
    expect(vibrationCue(OVER, OVER, 2)).toBeNull();
  });

  it("never cues a Spectator", () => {
    expect(vibrationCue(playing(1), playing(2), null)).toBeNull();
    expect(vibrationCue(playing(1), OVER, null)).toBeNull();
  });
});

describe("soloTurnMoment", () => {
  const game: GameState = dealGame(7, 0);

  it("is the turn while a Game is played", () => {
    expect(soloTurnMoment(game, false)).toEqual({ phase: "playing", turn: 0 });
  });

  it("is nothing before a Game or during the Tribute", () => {
    expect(soloTurnMoment(null, false)).toEqual(BETWEEN);
    expect(soloTurnMoment(game, true)).toEqual(BETWEEN);
  });

  it("is over once three Players are out", () => {
    const over: GameState = { ...game, finishingOrder: [0, 1, 2] };

    expect(soloTurnMoment(over, false).phase).toBe("over");
  });
});

function table(phase: StateSnapshotPayload["phase"], turn: TurnMoment["turn"]) {
  return { phase, turn };
}

describe("roomTurnMoment", () => {
  it("is the turn while a Game is played", () => {
    expect(roomTurnMoment(table("playing", 3))).toEqual({ phase: "playing", turn: 3 });
  });

  it("is over between Games and during the Tribute that follows", () => {
    expect(roomTurnMoment(table("between_games", null)).phase).toBe("over");
    expect(roomTurnMoment(table("tribute", null)).phase).toBe("over");
  });

  it("is nothing while the Room waits for Players", () => {
    expect(roomTurnMoment(table("waiting", null))).toEqual(BETWEEN);
  });
});
