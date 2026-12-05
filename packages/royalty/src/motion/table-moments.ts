import type { StateSnapshotPayload } from "@projects/room-protocol/royalty";

import { gameIsOver } from "../engine";
import type { GameState } from "../engine";
import type { TableMoment } from "./play-motion";

// A solo (or Watch) Game as motion sees it: in play until it's over.
export function soloMoment(game: GameState | null): TableMoment {
  return {
    inPlay: game !== null && !gameIsOver(game),
    top: game?.trick.top ?? null,
    lastPlayer: game?.trick.lastPlayer ?? null,
  };
}

// A Room's Table as motion sees it: in play only while a Game is being played.
export function roomMoment(table: StateSnapshotPayload): TableMoment {
  return { inPlay: table.phase === "playing", top: table.top, lastPlayer: table.lastPlayer };
}
