import { decodeEvent } from "@projects/room-protocol/kinds";
import type { RoomKindModule, RoomRow } from "@projects/room-protocol/room-kind";
import { replayLog } from "@projects/room-server/room-step";
import type { LoggedEvent } from "@projects/room-server/room-step";

import { moduleFor, roomKindOf } from "./room-kinds";
import type { WorkerRoomKind } from "./room-kinds";
import { visibilityOf } from "./room-session";
import type { Visibility } from "./room-session";
import type { Founding, RoomStore } from "./room-store";

// A Room in memory: its kind's module, the reducer state and the founding
// facts. `slug` is null for Rooms founded before it was stored.
export type LoadedRoom = {
  kindModule: RoomKindModule;
  state: unknown;
  nextPosition: number;
  kind: WorkerRoomKind;
  creatorId: string;
  slug: string | null;
  visibility: Visibility;
  // Closed for good (`room.closed` is in its log): every intent but the
  // host's Play again is refused.
  closed: boolean;
  // Its host has sent everyone on (`room.next` is in its log).
  finished: boolean;
};

// Records a new Room's founding facts and starts it from the initial state.
export function foundRoom(
  store: RoomStore,
  objectId: string,
  founding: Founding & { kind: WorkerRoomKind },
): LoadedRoom {
  store.found(founding);

  const kindModule = moduleFor(founding.kind);
  const row = roomRow(objectId, founding.creatorId, founding.kind);
  const state = kindModule.reducer.initialState(row);

  return { ...founding, kindModule, state, nextPosition: 0, closed: false, finished: false };
}

// Rebuilds the Room from its stored events; null when it was never founded.
export function loadRoom(store: RoomStore, objectId: string): LoadedRoom | null {
  const meta = store.meta();

  const creatorId = meta.get("creator");
  const kind = roomKindOf(meta.get("kind") ?? null);

  if (creatorId === undefined || kind === null) {
    return null;
  }

  const log = store.events().map((row): LoggedEvent => {
    const parsed = decodeEvent(row.body);

    return { position: row.position, event: parsed.ok ? parsed.value : null };
  });

  const kindModule = moduleFor(kind);
  const initial = kindModule.reducer.initialState(roomRow(objectId, creatorId, kind));
  const { state, nextPosition, closed, finished } = replayLog(kindModule.reducer, initial, log);
  const slug = meta.get("slug") ?? null;
  const visibility = visibilityOf(meta.get("visibility"));

  return { kindModule, state, nextPosition, kind, creatorId, slug, visibility, closed, finished };
}

function roomRow(objectId: string, creatorId: string, kind: WorkerRoomKind): RoomRow {
  return {
    id: objectId,
    slug: objectId,
    kind,
    name: null,
    createdBy: creatorId,
    createdAt: 0,
  };
}
