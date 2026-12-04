import { GUEST_ROOM_CHAT } from "@projects/room-protocol/features";
import type { RoomKindModule } from "@projects/room-protocol/room-kind";
import { hostedModule } from "@projects/room-server/room-kinds";
import { royaltyRoomKind } from "@projects/royalty/room";
import { tictactoeRoomKind } from "@projects/tic-tac-toe/room";

// The Room kinds this Worker hosts, from their game packages (the same
// modules the Bun server registers). A Royalty Room takes chat, which only a
// guest holding a Seat may send (`guest-chat.ts`), while `GUEST_ROOM_CHAT`
// is on; off, it's the game alone and chat intents are refused. Typed at
// `unknown` state: the RoomObject only ever hands a kind back the state its
// own reducer produced.
const hosted = {
  tictactoe: hostedModule(tictactoeRoomKind),
  royalty: hostedModule(royaltyRoomKind, { chat: GUEST_ROOM_CHAT }),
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
