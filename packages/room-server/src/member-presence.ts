import { and, eq, isNotNull, lt, sql } from "drizzle-orm";
import type { AnyColumn, SQL } from "drizzle-orm";

import { user } from "@projects/db/schema/auth";
import { roomMember } from "@projects/db/schema/room";
import { ROYALTY_MEMBER_CAP } from "@projects/room-protocol/limits";

import type { RoomServerDb } from "./types";

// A Member's slot in a Room: 0 up to the Room kind's Member cap.
export type Slot = number;

export type MemberInfo = {
  slot: Slot;
  displayName: string;
  lastSeenAt: number | null;
};

// The lowest free slot under the Room kind's Member cap, or null when full.
export function allocateSlot(taken: ReadonlySet<number>, cap: number): Slot | null {
  for (let s = 0; s < cap; s++) {
    if (!taken.has(s)) {
      return s;
    }
  }

  return null;
}

// Rows past the largest cap any Room kind has are corrupt, not just full.
function isSlot(n: number): boolean {
  return Number.isInteger(n) && n >= 0 && n < ROYALTY_MEMBER_CAP;
}

export async function loadMembers(
  db: RoomServerDb,
  roomId: string,
): Promise<Map<string, MemberInfo>> {
  const rows = await db
    .select({
      userId: roomMember.userId,
      slotIndex: roomMember.slotIndex,
      lastSeenAt: roomMember.lastSeenAt,
      displayName: user.name,
    })
    .from(roomMember)
    .innerJoin(user, eq(roomMember.userId, user.id))
    .where(eq(roomMember.roomId, roomId));

  const out = new Map<string, MemberInfo>();

  for (const row of rows) {
    if (!isSlot(row.slotIndex)) {
      console.warn("loadMembers: skipping row with out-of-range slotIndex", {
        roomId,
        userId: row.userId,
        slotIndex: row.slotIndex,
      });
      continue;
    }

    out.set(row.userId, {
      slot: row.slotIndex,
      displayName: row.displayName,
      lastSeenAt: row.lastSeenAt instanceof Date ? row.lastSeenAt.getTime() : row.lastSeenAt,
    });
  }

  return out;
}

export async function loadDisplayName(db: RoomServerDb, userId: string): Promise<string | null> {
  const rows = await db.select({ name: user.name }).from(user).where(eq(user.id, userId)).limit(1);

  return rows[0]?.name ?? null;
}

export async function insertMemberRow(
  db: RoomServerDb,
  roomId: string,
  userId: string,
  slot: Slot,
  joinedAt: number,
): Promise<void> {
  await db.insert(roomMember).values({
    roomId,
    userId,
    slotIndex: slot,
    joinedAt: new Date(joinedAt),
    lastSeenAt: null,
  });
}

export async function setMemberLastSeen(
  db: RoomServerDb,
  roomId: string,
  userId: string,
  lastSeenAt: number | null,
): Promise<void> {
  await db
    .update(roomMember)
    .set({ lastSeenAt: lastSeenAt === null ? null : new Date(lastSeenAt) })
    .where(and(eq(roomMember.roomId, roomId), eq(roomMember.userId, userId)));
}

// Unconditional delete for explicit leave — no reconnect race to guard against.
export async function deleteMemberRow(
  db: RoomServerDb,
  roomId: string,
  userId: string,
): Promise<void> {
  await db
    .delete(roomMember)
    .where(and(eq(roomMember.roomId, roomId), eq(roomMember.userId, userId)));
}

// Whether the Room is still open: a closed Room's log holds the durable
// `room.closed` (see `closesRoom` in room-step.ts), which replay relies on too.
export function isOpenRoom(roomId: AnyColumn): SQL {
  return sql`not exists (select 1 from room_event re where re.room_id = ${roomId} and re.kind = ${"room.closed"})`;
}

// Count of Memberships owned by this User across open Rooms — drives the soft
// cap. A closed Room frees its Members' slots.
export async function countMembershipsForUser(db: RoomServerDb, userId: string): Promise<number> {
  const rows = await db
    .select({ count: sql<number>`count(*)`.mapWith(Number) })
    .from(roomMember)
    .where(and(eq(roomMember.userId, userId), isOpenRoom(roomMember.roomId)));

  return rows[0]?.count ?? 0;
}

export type StaleMemberRow = { userId: string; slot: Slot };

// Loads rows whose `last_seen_at` is non-null and older than `threshold`.
// Online Members have `last_seen_at = null` and are excluded by `isNotNull`.
export async function loadStaleMembers(
  db: RoomServerDb,
  roomId: string,
  threshold: number,
): Promise<ReadonlyArray<StaleMemberRow>> {
  const rows = await db
    .select({ userId: roomMember.userId, slotIndex: roomMember.slotIndex })
    .from(roomMember)
    .where(
      and(
        eq(roomMember.roomId, roomId),
        isNotNull(roomMember.lastSeenAt),
        lt(roomMember.lastSeenAt, new Date(threshold)),
      ),
    );

  const out: Array<StaleMemberRow> = [];

  for (const row of rows) {
    if (!isSlot(row.slotIndex)) {
      continue;
    }

    out.push({ userId: row.userId, slot: row.slotIndex });
  }

  return out;
}

// Conditional delete: succeeds only if `last_seen_at` is *still* older than
// `threshold`. If the User reconnected between the read and the delete,
// `lastSeenAt` is now `null` (or a later timestamp) and the WHERE clause
// excludes the row — `rowsAffected` is 0 and the caller skips emitting a
// member_left event.
export async function deleteStaleMember(
  db: RoomServerDb,
  roomId: string,
  userId: string,
  threshold: number,
): Promise<boolean> {
  const result = await db
    .delete(roomMember)
    .where(
      and(
        eq(roomMember.roomId, roomId),
        eq(roomMember.userId, userId),
        isNotNull(roomMember.lastSeenAt),
        lt(roomMember.lastSeenAt, new Date(threshold)),
      ),
    );

  return result.rowsAffected > 0;
}
