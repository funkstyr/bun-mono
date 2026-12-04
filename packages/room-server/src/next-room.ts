import { nextRoomSlugOf } from "@projects/room-protocol/kinds";
import type { ActorIntent } from "@projects/room-protocol/room-kind";

// Play again, as both hosts gate it: the Bun RoomActor and the rooms-worker's
// Durable Object. Pure, so the rooms-worker bundles it into workerd.

// Why an intent is refused for the Room being closed, or null. A closed Room
// takes only Play again (its reducer decides who may send it, and once).
export function closedRoomRejection(closed: boolean, intent: ActorIntent): string | null {
  return closed && nextRoomSlugOf(intent) === null ? "room_closed" : null;
}

// Where a Room stands for Play again: who hosts it, whether it is closed,
// and whether it has already sent everyone on (`room.next`).
export type PlayAgainStanding = { host: string; closed: boolean; finished: boolean };

// The next Room a host must look up before the reducer sees this intent:
// Play again's, from the host of a closed Room not yet moved on. Null for
// anything else, which the reducer refuses itself (`not_host`,
// `room_not_closed`, `next_room_set`) without a lookup, so the rooms-worker
// never founds a Room the reducer would then refuse.
export function nextRoomToCheck(
  intent: ActorIntent,
  fromUserId: string,
  room: PlayAgainStanding,
): string | null {
  const takes = fromUserId === room.host && room.closed && !room.finished;

  return takes ? nextRoomSlugOf(intent) : null;
}

// What a host knows about the Room a Play again points to.
export type NextRoomFacts = { kind: string; createdBy: string; closed: boolean };

// Why the next Room is refused, or null: it must be another open Room of the
// same kind that the sender created, so a host can only send everyone to a
// real table of their own, never to an arbitrary place.
export function nextRoomRejection(
  here: { slug: string | null; kind: string },
  fromUserId: string,
  nextSlug: string,
  next: NextRoomFacts | null,
): string | null {
  const valid =
    next !== null &&
    nextSlug !== here.slug &&
    next.kind === here.kind &&
    next.createdBy === fromUserId &&
    !next.closed;

  return valid ? null : "invalid_next_room";
}
