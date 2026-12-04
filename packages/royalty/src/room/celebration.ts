import type { StateSnapshotPayload } from "@projects/room-protocol/royalty";

import type { Title } from "../engine";

// The viewer's Title in the Game just decided; null while a Game is on, or
// for anyone without a Seat in it (Spectators, the queue).
export function viewerTitle(table: StateSnapshotPayload): Title | null {
  if (table.phase !== "between_games" || table.mySeat === null || table.titles === null) {
    return null;
  }

  return table.titles[table.mySeat];
}

// The Game the viewer has just won as King, or null.
export function crownedGame(table: StateSnapshotPayload): number | null {
  return viewerTitle(table) === "king" ? table.gameNumber : null;
}
