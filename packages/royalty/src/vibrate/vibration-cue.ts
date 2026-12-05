import type { StateSnapshotPayload } from "@projects/room-protocol/royalty";

import { gameIsOver } from "../engine";
import type { GameState, Seat } from "../engine";

// What vibration follows at the Table: a Game being played and whose turn it is, a Game just
// over, or neither (before the first deal, a solo Tribute, a Room waiting for Players).
export type TurnMoment = {
  phase: "playing" | "over" | "other";
  turn: Seat | null;
};

// Why the phone buzzes: it became your turn, or the Game ended.
export type VibrationCue = "your-turn" | "game-end";

const NOTHING: TurnMoment = { phase: "other", turn: null };

// The cue from one moment to the next, or null. `viewerSeat` is yours; a Spectator (null) gets
// none. Only a change cues, so a re-render or a reload mid-turn stays quiet.
export function vibrationCue(
  prev: TurnMoment,
  next: TurnMoment,
  viewerSeat: Seat | null,
): VibrationCue | null {
  if (viewerSeat === null) {
    return null;
  }

  if (prev.phase !== "over" && next.phase === "over") {
    return "game-end";
  }

  const yours = (moment: TurnMoment): boolean =>
    moment.phase === "playing" && moment.turn === viewerSeat;

  return yours(next) && !yours(prev) ? "your-turn" : null;
}

// A solo Game: over once three Players are out; nothing while the Tribute runs.
export function soloTurnMoment(game: GameState | null, inTribute: boolean): TurnMoment {
  if (game === null) {
    return NOTHING;
  }

  if (gameIsOver(game)) {
    return { phase: "over", turn: null };
  }

  return inTribute ? NOTHING : { phase: "playing", turn: game.turn };
}

// A Room's Table: over between Games and through the Tribute that follows one.
export function roomTurnMoment(table: Pick<StateSnapshotPayload, "phase" | "turn">): TurnMoment {
  if (table.phase === "playing") {
    return { phase: "playing", turn: table.turn };
  }

  return table.phase === "waiting" ? NOTHING : { phase: "over", turn: null };
}
