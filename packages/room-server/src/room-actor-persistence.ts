import { eq, sql } from "drizzle-orm";

import { roomEvent } from "@projects/db/schema/room";
import type { EventEnvelope } from "@projects/room-protocol/envelope";
import { durable, parseKnownEvent } from "@projects/room-protocol/kinds";
import type { KnownEvent } from "@projects/room-protocol/kinds";
import type { RoomRow } from "@projects/room-protocol/room-kind";

import { loadMembers } from "./member-presence";
import type { MemberInfo } from "./member-presence";
import type { LoggedEvent } from "./room-step";
import type { RoomServerDb } from "./types";

const EVENT_LOG_CAP = 500;

type RoomEventRow = typeof roomEvent.$inferSelect;

export type RehydratedRoom = {
  log: Array<LoggedEvent>;
  members: ReadonlyMap<string, MemberInfo>;
};

// Loads the Room's whole event log, oldest first, plus the current member
// set. The caller (RoomActor) replays the log with `replayLog`.
export async function rehydrateRoom(db: RoomServerDb, room: RoomRow): Promise<RehydratedRoom> {
  const rows = await db
    .select()
    .from(roomEvent)
    .where(eq(roomEvent.roomId, room.id))
    .orderBy(roomEvent.position);

  const log = rows.map((row) => ({ position: row.position, event: rowToDurableEvent(row) }));
  const members = await loadMembers(db, room.id);

  return { log, members };
}

// Append a durable event and prune the room's log to EVENT_LOG_CAP rows
// in one transaction.
export async function persistAndPruneEvent(
  db: RoomServerDb,
  roomId: string,
  ev: EventEnvelope,
): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.insert(roomEvent).values({
      roomId,
      position: ev.position,
      id: ev.id,
      kind: ev.kind,
      fromUserId: ev.from,
      payload: JSON.stringify(ev.payload),
      ts: ev.ts,
    });

    const countRow = await tx
      .select({ count: sql<number>`count(*)`.mapWith(Number).as("count") })
      .from(roomEvent)
      .where(eq(roomEvent.roomId, roomId));

    const count = countRow[0]?.count ?? 0;

    if (count > EVENT_LOG_CAP) {
      const toDelete = count - EVENT_LOG_CAP;
      await tx.run(sql`
        delete from room_event
        where room_id = ${roomId}
          and position in (
            select position from room_event
            where room_id = ${roomId}
            order by position asc
            limit ${toDelete}
          )
      `);
    }
  });
}

function rowToDurableEvent(row: RoomEventRow): KnownEvent | null {
  // Source of truth for "is this kind durable" lives in
  // `@projects/room-protocol/kinds`. A row whose kind isn't in the registry
  // (legacy data), whose payload no longer matches its kind's schema, or
  // whose kind is registered as transient (shouldn't be in the log, but
  // defensive) is dropped from rehydration.
  // Stored payloads are untrusted until `parseKnownEvent` validates them below.
  const payload: unknown = JSON.parse(row.payload);

  const parsed = parseKnownEvent({
    kind: row.kind,
    payload,
    id: row.id,
    ts: row.ts,
    position: row.position,
    from: row.fromUserId,
    durable: true,
  });

  if (!parsed.ok) {
    return null;
  }

  if (!durable[parsed.value.kind]) {
    return null;
  }

  return parsed.value;
}
