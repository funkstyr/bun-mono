import type { EventEnvelope } from "@projects/room-protocol/envelope";
import type { ActorIntent, RateLimit, SeatFill } from "@projects/room-protocol/room-kind";
import {
  closedRoomRejection,
  nextRoomRejection,
  nextRoomToCheck,
} from "@projects/room-server/next-room";
import type { NextRoomFacts } from "@projects/room-server/next-room";
import { closesRoom, finishesRoom } from "@projects/room-server/room-step";
import { rateLimitRejection } from "@projects/room-server/send-rate-limit";
import type { SendRateLimitState } from "@projects/room-server/send-rate-limit";

import { chatRejection } from "./guest-chat";
import type { Founding } from "./room-store";

// The pure half of a Room hosted in a Durable Object: guest identity and the
// Lobby Listing rules. One reducer step and its envelopes are shared with the
// Bun RoomActor (`@projects/room-server/room-step`). The Durable Object owns
// sockets and storage; everything here runs (and is tested) without the
// Workers runtime.

const GUEST_SECRET = /^[A-Za-z0-9-]{16,64}$/;

// A guest's secret is a random token the browser keeps to itself. It is the
// guest's only credential, so it must never appear in anything we broadcast.
export function isGuestSecret(value: string): boolean {
  return GUEST_SECRET.test(value);
}

// The public player id for a guest: a short SHA-256 of their secret. Other
// players see this id in snapshots, and can't turn it back into the secret.
export async function guestPlayerId(secret: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");

  return `g-${hex.slice(0, 16)}`;
}

// The Room's name in analytics: its slug, or (for a Room founded before slugs
// were stored) its Durable Object id.
export function slugFor(room: { slug: string | null }, objectId: string): string {
  return room.slug ?? objectId;
}

export type Visibility = "public" | "private";

// A Room is public only when its founder asked for it. Anything else, and
// every Room founded before Visibility existed, is private: never listed.
export function visibilityOf(value: string | null | undefined): Visibility {
  return value === "public" ? "public" : "private";
}

export type ListingStatus = "listed" | "delisted";

// A table with Seats and a queue as it stands: its fill and its kind's
// queue cap (`RoomKindModule.table`).
export type TableFacts = { fill: SeatFill; queueCap: number };

export type ListingFacts = {
  visibility: Visibility;
  creatorId: string;
  hasOpenSeat: boolean;
  // Player ids of every guest connected now, one per socket; Spectators
  // aren't guests and are left out.
  connectedGuestIds: ReadonlyArray<string>;
  // Null for kinds without Seats and a queue (tic-tac-toe).
  table: TableFacts | null;
  // Closed by its host: nobody can join it any more.
  closed: boolean;
};

// A public Room is listed only while someone can still join it, so never
// once closed. A table with Seats (Royalty) stays listed while anyone is
// connected and its queue has room: newcomers take a free bot Seat or queue.
// Any other Room is listed only while waiting for a player: its creator is
// connected, no other guest has arrived and the seat is free.
export function listingStatus(facts: ListingFacts): ListingStatus {
  const { visibility, creatorId, hasOpenSeat, connectedGuestIds, table, closed } = facts;

  if (visibility !== "public" || closed) {
    return "delisted";
  }

  if (table !== null) {
    const queueHasRoom = table.fill.queued < table.queueCap;

    return connectedGuestIds.length > 0 && queueHasRoom ? "listed" : "delisted";
  }

  const creatorHere = connectedGuestIds.includes(creatorId);
  const onlyCreator = connectedGuestIds.every((id) => id === creatorId);

  return hasOpenSeat && creatorHere && onlyCreator ? "listed" : "delisted";
}

// What the Lobby was last told about a Room, or should be now.
export type ListingState = { status: ListingStatus; fill: SeatFill | null };

// The Lobby call that brings it up to date: list (also to refresh a listed
// table's seat fill), delist, or nothing when it already shows this.
export function lobbyCall(told: ListingState, next: ListingState): "list" | "delist" | null {
  if (next.status === "delisted") {
    return told.status === "delisted" ? null : "delist";
  }

  const sameFill =
    told.fill?.humanSeats === next.fill?.humanSeats && told.fill?.queued === next.fill?.queued;

  return told.status === "listed" && sameFill ? null : "list";
}

// What the intent check reads of a Room: whether it is closed, its kind's
// send budgets, and whether the sender holds a Seat (null in a kind without
// Seats).
export type IntentGate = {
  closed: boolean;
  rateLimits: ReadonlyArray<RateLimit>;
  holdsSeat: boolean | null;
};

// Why a guest's intent is refused before it reaches the reducer, or null to
// let it through: nothing but the host's Play again goes into a closed Room,
// only a guest holding a Seat may chat (`guest-chat.ts`), and each guest
// keeps within the kind's send budgets (the same rules the Bun actor applies).
export function guestIntentRejection(
  room: IntentGate,
  limits: SendRateLimitState,
  intent: ActorIntent,
  guestId: string,
  now: number,
): string | null {
  return (
    closedRoomRejection(room.closed, intent) ??
    chatRejection(intent.kind, room.holdsSeat) ??
    rateLimitRejection(room.rateLimits, limits, intent.kind, guestId, now)
  );
}

// What a committed step does to the Room: `room.closed` closes it, while its
// sockets stay so viewers can follow the host; `room.next` finishes it, and
// the object closes every socket after the broadcast.
type Standing = { closed: boolean; finished: boolean };

type StepEffect = Standing & { closeSockets: boolean };

export function afterStep(
  was: Standing,
  events: ReadonlyArray<Pick<EventEnvelope, "kind">>,
): StepEffect {
  const finishing = finishesRoom(events);

  return {
    closed: was.closed || closesRoom(events),
    finished: was.finished || finishing,
    closeSockets: finishing,
  };
}

// The Room a host's Play again names, founded for them if nobody has
// connected to it yet: guests have no create call, a Room is founded by its
// first handshake, so the closed Room founds it on the host's behalf.
export function nextRoomFounding(
  here: { kind: string; creatorId: string; visibility: Visibility },
  nextSlug: string,
): Founding {
  return {
    creatorId: here.creatorId,
    kind: here.kind,
    slug: nextSlug,
    visibility: here.visibility,
  };
}

// A Room as `nextRoomRejection` reads it; null when it was never founded.
export function nextRoomFacts(
  room: { kind: string; creatorId: string; closed: boolean } | null,
): NextRoomFacts | null {
  return room === null ? null : { kind: room.kind, createdBy: room.creatorId, closed: room.closed };
}

// Why the host's Play again is refused for its next Room, or null to let it
// through (as for every other intent, and anyone else's Play again: the
// reducer refuses them). `foundNext` asks the next Room's object to found it
// for the host unless it exists, and says what it is; never called for this
// Room itself. A failure is reported (its message) to `onFailure` and refused.
export async function nextRoomRefusal(
  here: {
    slug: string | null;
    kind: string;
    creatorId: string;
    visibility: Visibility;
    closed: boolean;
    finished: boolean;
  },
  intent: ActorIntent,
  viewerId: string,
  foundNext: (founding: Founding) => Promise<NextRoomFacts | null>,
  onFailure: (message: string) => void = () => {},
): Promise<string | null> {
  const standing = { host: here.creatorId, closed: here.closed, finished: here.finished };
  const nextSlug = nextRoomToCheck(intent, viewerId, standing);

  if (nextSlug === null) {
    return null;
  }

  if (nextSlug === here.slug) {
    return nextRoomRejection(here, viewerId, nextSlug, null);
  }

  try {
    const next = await foundNext(nextRoomFounding(here, nextSlug));

    return nextRoomRejection(here, viewerId, nextSlug, next);
  } catch (error) {
    onFailure(error instanceof Error ? error.message : String(error));

    return "next_room_unavailable";
  }
}
