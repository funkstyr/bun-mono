import { eq } from "drizzle-orm";

import { room as roomTable } from "@projects/db/schema/room";

import { chatReducer } from "./chat-reducer";
import { RoomActor } from "./room-actor";
import type { RoomActorDeps } from "./room-actor";
import type { RoomServerDb, RoomRow } from "./types";

export type RegistryDeps = {
  db?: RoomServerDb;
  now?: () => number;
  nextEventId?: () => string;
};

export type ResolvedRoom = { actor: RoomActor; row: RoomRow };

const actors = new Map<string, RoomActor>();

export async function getOrCreateActorBySlug(
  slug: string,
  deps: RegistryDeps = {},
): Promise<ResolvedRoom | null> {
  // The app's db singleton is loaded lazily so callers that inject `db`
  // (tests) never construct it or trigger its env validation.
  const dbInst = deps.db ?? (await import("@projects/db")).db;

  const rows = await dbInst.select().from(roomTable).where(eq(roomTable.slug, slug)).limit(1);
  const row = rows[0];

  if (!row) {
    return null;
  }

  const roomRow: RoomRow = {
    id: row.id,
    slug: row.slug,
    kind: row.kind,
    name: row.name,
    createdBy: row.createdBy,
    createdAt: row.createdAt.getTime(),
  };

  const cached = actors.get(roomRow.id);

  if (cached) {
    return { actor: cached, row: roomRow };
  }

  const actorDeps: RoomActorDeps = { db: dbInst };

  if (deps.now !== undefined) {
    actorDeps.now = deps.now;
  }

  if (deps.nextEventId !== undefined) {
    actorDeps.nextEventId = deps.nextEventId;
  }

  const actor = new RoomActor(roomRow, chatReducer, actorDeps);
  actors.set(roomRow.id, actor);

  return { actor, row: roomRow };
}

export function resetRegistryForTests(): void {
  actors.clear();
}

export function iterateActors(): Iterable<RoomActor> {
  return actors.values();
}
