import { decodeEvent } from "@projects/room-protocol/kinds";
import { replayLog } from "@projects/room-server/room-step";
import type { LoggedEvent } from "@projects/room-server/room-step";
import type { RoomRow } from "@projects/room-server/types";

import { roomKindOf, runtimeFor } from "./room-kinds";
import type { KindRuntime, WorkerRoomKind } from "./room-kinds";
import { visibilityOf } from "./room-session";
import type { Visibility } from "./room-session";
import type { Founding, RoomStore } from "./room-store";

// A Room in memory: its kind's runtime, the reducer state and the founding
// facts. `slug` is null for Rooms founded before it was stored.
export type LoadedRoom = {
  runtime: KindRuntime;
  state: unknown;
  nextPosition: number;
  kind: WorkerRoomKind;
  creatorId: string;
  slug: string | null;
  visibility: Visibility;
};

// Records a new Room's founding facts and starts it from the initial state.
export function foundRoom(
  store: RoomStore,
  objectId: string,
  founding: Founding & { kind: WorkerRoomKind },
): LoadedRoom {
  store.found(founding);

  const runtime = runtimeFor(founding.kind);
  const state = runtime.reducer.initialState(roomRow(objectId, founding.creatorId, founding.kind));

  return { ...founding, runtime, state, nextPosition: 0 };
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

  const runtime = runtimeFor(kind);
  const initial = runtime.reducer.initialState(roomRow(objectId, creatorId, kind));
  const { state, nextPosition } = replayLog(runtime.reducer, initial, log);
  const slug = meta.get("slug") ?? null;
  const visibility = visibilityOf(meta.get("visibility"));

  return { runtime, state, nextPosition, kind, creatorId, slug, visibility };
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
