import type { EventEnvelope } from "@projects/room-protocol/envelope";
import type { ActorIntent, RateLimit, SeatFill } from "@projects/room-protocol/room-kind";
import { closesRoom } from "@projects/room-server/room-step";
import { rateLimitRejection } from "@projects/room-server/send-rate-limit";
import type { SendRateLimitState } from "@projects/room-server/send-rate-limit";

import { chatRejection } from "./guest-chat";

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
// let it through: nothing goes into a closed Room, only a guest holding a
// Seat may chat (`guest-chat.ts`), and each guest keeps within the kind's
// send budgets (the same rule the Bun actor applies).
export function guestIntentRejection(
  room: IntentGate,
  limits: SendRateLimitState,
  intentKind: ActorIntent["kind"],
  guestId: string,
  now: number,
): string | null {
  if (room.closed) {
    return "room_closed";
  }

  const chatRefused = chatRejection(intentKind, room.holdsSeat);

  if (chatRefused !== null) {
    return chatRefused;
  }

  return rateLimitRejection(room.rateLimits, limits, intentKind, guestId, now);
}

// Whether a step's events close a Room that was open until now: the object
// then closes every socket once they're broadcast.
export function closesNow(wasClosed: boolean, events: ReadonlyArray<EventEnvelope>): boolean {
  return !wasClosed && closesRoom(events);
}
