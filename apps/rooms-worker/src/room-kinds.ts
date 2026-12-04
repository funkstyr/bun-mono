import type { RoomKindModule } from "@projects/room-protocol/room-kind";
import { hostedModule } from "@projects/room-server/room-kinds";
import { royaltyRoomKind } from "@projects/royalty/room";
import { tictactoeRoomKind } from "@projects/tic-tac-toe/room";

// The Room kinds this Worker hosts, from their game packages (the same
// modules the Bun server registers), each with the companions it takes on
// both hosts: a Royalty Room also takes chat, which only a guest holding a
// Seat may send (`guest-chat.ts`). Typed at `unknown` state: the RoomObject
// only ever hands a kind back the state its own reducer produced.
const hosted = {
  tictactoe: hostedModule(tictactoeRoomKind),
  royalty: hostedModule(royaltyRoomKind),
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
