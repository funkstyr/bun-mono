import type { RoomKind, RoomKindModule } from "@projects/room-protocol/room-kind";

import { chatRoomKind } from "./chat-kind";
import { royaltyRoomKind } from "./royalty-kind";
import { tictactoeRoomKind } from "./tictactoe-kind";

// Every Room kind's module, the one registry both hosts read: the Bun
// RoomActor (all kinds) and the rooms-worker (the kinds it hosts). Typed by
// `RoomKind`, so a kind added to the protocol without a module fails here.
const modules = {
  chat: chatRoomKind,
  royalty: royaltyRoomKind,
  tictactoe: tictactoeRoomKind,
} satisfies { readonly [K in RoomKind]: RoomKindModule };

export function roomKindModule(kind: RoomKind): RoomKindModule {
  return modules[kind];
}
