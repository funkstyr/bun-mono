import { ROYALTY_QUEUE_CAP } from "@projects/room-protocol/limits";

import { ALL_SEATS } from "./engine";
import type { Seat } from "./engine";
import type { StrategyName } from "./strategy/types";

// Who plays each Seat in a multiplayer Room: a bot running a strategy, or a
// human Player who claimed the Seat. Players who claim mid-Game, or when no
// bot Seat is free, wait in the queue; they take bot Seats at the next deal,
// so nobody inherits a bot's hand.
export type Slot = { kind: "human"; userId: string } | { kind: "bot"; strategy: StrategyName };

export type Occupancy = readonly [Slot, Slot, Slot, Slot];

// The Seats plus the Players queued for the next deal, oldest first.
export type Seating = { occupancy: Occupancy; queue: ReadonlyArray<string> };

export type SeatingResult =
  | { ok: true; seating: Seating }
  | { ok: false; reason: "already_seated" | "already_queued" | "queue_full" | "not_seated" };

// Multiplayer bots default to `hard`, so a four-Player table isn't trivial.
const ROOM_BOT: Slot = { kind: "bot", strategy: "hard" };

export function allBotOccupancy(): Occupancy {
  return [ROOM_BOT, ROOM_BOT, ROOM_BOT, ROOM_BOT];
}

export function findHumanSeat(occupancy: Occupancy, userId: string): Seat | null {
  return ALL_SEATS.find((seat) => isHeldBy(occupancy[seat], userId)) ?? null;
}

function isHeldBy(slot: Slot, userId: string): boolean {
  return slot.kind === "human" && slot.userId === userId;
}

function botSeats(occupancy: Occupancy): Array<Seat> {
  return ALL_SEATS.filter((seat) => occupancy[seat].kind === "bot");
}

function withSlot(occupancy: Occupancy, seat: Seat, slot: Slot): Occupancy {
  const next: [Slot, Slot, Slot, Slot] = [...occupancy];
  next[seat] = slot;

  return next;
}

// Takes the lowest bot Seat now when no Game is in progress and one is free
// of the queue; otherwise the Player joins the back of the queue, up to its cap.
export function claimSeat(
  seating: Seating,
  userId: string,
  gameInProgress: boolean,
): SeatingResult {
  if (findHumanSeat(seating.occupancy, userId) !== null) {
    return { ok: false, reason: "already_seated" };
  }

  if (seating.queue.includes(userId)) {
    return { ok: false, reason: "already_queued" };
  }

  const open = botSeats(seating.occupancy);
  const [first] = open;

  if (!gameInProgress && first !== undefined && open.length > seating.queue.length) {
    return {
      ok: true,
      seating: {
        ...seating,
        occupancy: withSlot(seating.occupancy, first, { kind: "human", userId }),
      },
    };
  }

  if (seating.queue.length >= ROYALTY_QUEUE_CAP) {
    return { ok: false, reason: "queue_full" };
  }

  return { ok: true, seating: { ...seating, queue: [...seating.queue, userId] } };
}

// A held Seat goes back to a bot at once (it plays on the Player's hand); a
// queued Player just leaves the queue.
export function releaseSeat(seating: Seating, userId: string): SeatingResult {
  const seat = findHumanSeat(seating.occupancy, userId);

  if (seat !== null) {
    return {
      ok: true,
      seating: { ...seating, occupancy: withSlot(seating.occupancy, seat, ROOM_BOT) },
    };
  }

  if (seating.queue.includes(userId)) {
    return {
      ok: true,
      seating: { ...seating, queue: seating.queue.filter((id) => id !== userId) },
    };
  }

  return { ok: false, reason: "not_seated" };
}

// At a deal, queued Players take bot Seats, oldest claim first. Anyone left
// over keeps waiting for a Seat to free up.
export function seatQueued(seating: Seating): Seating {
  let occupancy = seating.occupancy;
  const queue = [...seating.queue];

  for (const seat of botSeats(occupancy)) {
    const userId = queue.shift();

    if (userId === undefined) {
      break;
    }

    occupancy = withSlot(occupancy, seat, { kind: "human", userId });
  }

  return { occupancy, queue };
}
