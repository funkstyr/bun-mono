import type { RoomKind, RoomKindModule } from "@projects/room-protocol/room-kind";

import { chatRoomKind } from "./chat-kind";
import { dispatchByKind } from "./kind-dispatch";

// The Room kinds this server hosts. Chat is the primitive's own kind; the
// game kinds live in their game packages (`@projects/<game>/room`) and the
// app registers them at startup, so this package never imports a game.
const modules = new Map<RoomKind, RoomKindModule>([[chatRoomKind.kind, chatRoomKind]]);

// Each kind's module as Rooms run it, dispatching intents by kind.
const dispatched = new Map<RoomKind, RoomKindModule>();

// Rooms of these kinds also take chat, so Players can banter mid-Game over
// the socket they play on: Members on the Bun server, seated guests on the
// rooms-worker (which refuses chat from anyone without a Seat).
const TAKES_CHAT: ReadonlySet<RoomKind> = new Set(["royalty"]);

// The module a Room of this kind runs on either host: the kind's own, plus
// chat where the kind takes it and the host allows it (the rooms-worker's
// `GUEST_ROOM_CHAT`), dispatching intents by kind.
export function hostedModule(
  kindModule: RoomKindModule,
  { chat = true }: { chat?: boolean } = {},
): RoomKindModule {
  const companions = chat && TAKES_CHAT.has(kindModule.kind) ? [chatRoomKind] : [];

  return dispatchByKind(kindModule, companions);
}

export function registerRoomKinds(kinds: ReadonlyArray<RoomKindModule>): void {
  for (const kindModule of kinds) {
    modules.set(kindModule.kind, kindModule);
    dispatched.delete(kindModule.kind);
  }
}

// The module a Room of `kind` runs: the kind's own, plus chat where the kind
// takes it. Intents of any other kind are refused (`unknown_intent_kind`).
// Throws for a kind nobody registered: a Room of it can't run here.
export function roomKindModule(kind: RoomKind): RoomKindModule {
  const cached = dispatched.get(kind);

  if (cached !== undefined) {
    return cached;
  }

  const kindModule = modules.get(kind);

  if (kindModule === undefined) {
    throw new Error(`No RoomKindModule registered for "${kind}"`);
  }

  const module = hostedModule(kindModule);

  dispatched.set(kind, module);

  return module;
}
