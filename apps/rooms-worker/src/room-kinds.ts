import type { RoomKindModule } from "@projects/room-protocol/room-kind";
import { royaltyRoomKind } from "@projects/royalty/room";
import { tictactoeRoomKind } from "@projects/tic-tac-toe/room";

// The Room kinds this Worker hosts, registered from their game packages
// (the same modules the Bun server registers). Chat isn't hosted here: it
// needs signed-in Members. Typed at `unknown` state: the RoomObject only
// ever hands a kind back the state its own reducer produced.
const hosted = {
  tictactoe: tictactoeRoomKind,
  royalty: royaltyRoomKind,
} satisfies Record<string, RoomKindModule>;

export type WorkerRoomKind = keyof typeof hosted;

function isWorkerRoomKind(value: string): value is WorkerRoomKind {
  return Object.hasOwn(hosted, value);
}

export function roomKindOf(value: string | null): WorkerRoomKind | null {
  return value !== null && isWorkerRoomKind(value) ? value : null;
}

export function moduleFor(kind: WorkerRoomKind): RoomKindModule {
  return hosted[kind];
}
