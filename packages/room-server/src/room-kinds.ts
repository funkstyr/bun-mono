import type { RoomKind, RoomKindModule } from "@projects/room-protocol/room-kind";

import { chatRoomKind } from "./chat-kind";

// The Room kinds this server hosts. Chat is the primitive's own kind; the
// game kinds live in their game packages (`@projects/<game>/room`) and the
// app registers them at startup, so this package never imports a game.
const modules = new Map<RoomKind, RoomKindModule>([[chatRoomKind.kind, chatRoomKind]]);

export function registerRoomKinds(kinds: ReadonlyArray<RoomKindModule>): void {
  for (const kindModule of kinds) {
    modules.set(kindModule.kind, kindModule);
  }
}

// Throws for a kind nobody registered: a Room of it can't run here.
export function roomKindModule(kind: RoomKind): RoomKindModule {
  const kindModule = modules.get(kind);

  if (kindModule === undefined) {
    throw new Error(`No RoomKindModule registered for "${kind}"`);
  }

  return kindModule;
}
