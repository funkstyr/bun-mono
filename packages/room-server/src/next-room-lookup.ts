import { eq, sql } from "drizzle-orm";

import { room } from "@projects/db/schema/room";

import { isOpenRoom } from "./member-presence";
import type { NextRoomFacts } from "./next-room";
import type { RoomServerDb } from "./types";

// The Room a Play again points to, as `nextRoomRejection` reads it, or null
// when no Room has that slug.
export async function loadNextRoomFacts(
  db: RoomServerDb,
  slug: string,
): Promise<NextRoomFacts | null> {
  const rows = await db
    .select({
      kind: room.kind,
      createdBy: room.createdBy,
      open: sql<number>`${isOpenRoom(room.id)}`.mapWith(Number),
    })
    .from(room)
    .where(eq(room.slug, slug))
    .limit(1);

  const row = rows[0];

  return row === undefined
    ? null
    : { kind: row.kind, createdBy: row.createdBy, closed: row.open === 0 };
}
