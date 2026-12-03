import type { EventEnvelope } from "@projects/room-protocol/envelope";
import { ROYALTY_QUEUE_CAP } from "@projects/room-protocol/limits";
import type { ActorIntent } from "@projects/room-server/room-actor";
import type { GameSignal, RoomReducer } from "@projects/room-server/types";

// The pure half of a Room hosted in a Durable Object: guest identity and one
// reducer step. The Durable Object owns sockets and storage; everything here
// runs (and is tested) without the Workers runtime.

// A kind's reducer, typed at the envelope level (as the Bun RoomActor does).
export type KindReducer<TState> = RoomReducer<ActorIntent, EventEnvelope, TState>;

export type RoomReducerAny = KindReducer<unknown>;

export type Clock = { now: () => number; nextEventId: () => string };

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

export type RoomStep<TState> =
  | {
      ok: true;
      state: TState;
      events: Array<EventEnvelope>;
      nextPosition: number;
      signals: Array<GameSignal>;
    }
  | { ok: false; rejection: EventEnvelope };

// Runs one intent through the reducer and stamps each durable event with the
// Room's next position. Nothing is committed: the caller persists `events`
// before adopting `state`.
export function stepRoom<TState>(
  reducer: KindReducer<TState>,
  state: TState,
  intent: ActorIntent,
  fromUserId: string,
  nextPosition: number,
  clock: Clock,
): RoomStep<TState> {
  const result = reducer.handle(state, intent, { ...clock, fromUserId });

  if (!result.ok) {
    return {
      ok: false,
      rejection: rejectionEnvelope(intent.intentId, result.reason, nextPosition, clock),
    };
  }

  let position = nextPosition;
  const events: Array<EventEnvelope> = [];

  for (const event of result.emit) {
    events.push({ ...event, position });

    if (event.durable) {
      position += 1;
    }
  }

  return {
    ok: true,
    state: result.state,
    events,
    nextPosition: position,
    signals: result.signals ?? [],
  };
}

// The Room's name in analytics: its slug, or (for a Room founded before slugs
// were stored) its Durable Object id.
export function slugFor(room: { slug: string | null }, objectId: string): string {
  return room.slug ?? objectId;
}

export function rejectionEnvelope(
  intentId: string,
  reason: string,
  position: number,
  clock: Clock,
): EventEnvelope {
  return {
    kind: "room.intent_rejected",
    payload: { intentId, reason },
    id: clock.nextEventId(),
    ts: clock.now(),
    position,
    from: null,
    durable: false,
  };
}

// The kind's per-viewer view (e.g. the tic-tac-toe board), sent on connect
// and after every change. Null when the kind has no view.
export function viewEnvelope<TState>(
  reducer: KindReducer<TState>,
  state: TState,
  viewerId: string | null,
  position: number,
  clock: Clock,
): EventEnvelope | null {
  const view = reducer.view?.(state, viewerId);

  if (view === undefined || view === null) {
    return null;
  }

  return {
    kind: view.kind,
    payload: view.payload,
    id: clock.nextEventId(),
    ts: clock.now(),
    position,
    from: null,
    durable: false,
  };
}

export type Visibility = "public" | "private";

// A Room is public only when its founder asked for it. Anything else, and
// every Room founded before Visibility existed, is private: never listed.
export function visibilityOf(value: string | null | undefined): Visibility {
  return value === "public" ? "public" : "private";
}

export type ListingStatus = "listed" | "delisted";

// How full a table with Seats is, as the Lobby shows it: human Seats out of
// four, and Players queued behind them. Counts only, never who.
export type SeatFill = { humanSeats: number; queued: number };

export type ListingFacts = {
  visibility: Visibility;
  creatorId: string;
  hasOpenSeat: boolean;
  // Player ids of every guest connected now, one per socket; Spectators
  // aren't guests and are left out.
  connectedGuestIds: ReadonlyArray<string>;
  // Null for kinds without Seats and a queue (tic-tac-toe).
  fill: SeatFill | null;
};

// A public Room is listed only while someone can still join it. A table
// with Seats (Royalty) stays listed while anyone is connected and its queue
// has room: newcomers take a free bot Seat or queue. Any other Room is
// listed only while waiting for a player: its creator is connected, no
// other guest has arrived and the seat is free.
export function listingStatus(facts: ListingFacts): ListingStatus {
  const { visibility, creatorId, hasOpenSeat, connectedGuestIds, fill } = facts;

  if (visibility !== "public") {
    return "delisted";
  }

  if (fill !== null) {
    return connectedGuestIds.length > 0 && fill.queued < ROYALTY_QUEUE_CAP ? "listed" : "delisted";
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
