import type { RoomKindModule } from "@projects/room-protocol/room-kind";
import { roomKindModule } from "@projects/room-server/room-kinds";

// The Room kinds this Worker hosts. Each kind's module (reducer, driver,
// vacate, open-seat and table rules) comes from the registry the Bun host
// reads too; chat isn't hosted here (it needs signed-in Members).
const HOSTED = ["tictactoe", "royalty"] as const;

export type WorkerRoomKind = (typeof HOSTED)[number];

function isWorkerRoomKind(value: string): value is WorkerRoomKind {
  return HOSTED.some((kind) => kind === value);
}

export function roomKindOf(value: string | null): WorkerRoomKind | null {
  return value !== null && isWorkerRoomKind(value) ? value : null;
}

// Typed at `unknown` state: the RoomObject only ever hands a kind back the
// state its own reducer produced.
export function moduleFor(kind: WorkerRoomKind): RoomKindModule {
  return roomKindModule(kind);
}
