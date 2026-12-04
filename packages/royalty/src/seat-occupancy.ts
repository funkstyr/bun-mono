import { ROYALTY_QUEUE_CAP } from "@projects/room-protocol/limits";

import { ALL_SEATS } from "./engine";
import type { Seat } from "./engine";
import type { StrategyName } from "./strategy/types";

// Who plays each Seat in a multiplayer Room: a bot running a strategy, or a
// human Player who claimed the Seat. Players who claim mid-Game, or when no
// bot Seat is free, wait in the queue; they take bot Seats at the next deal,
// so nobody inherits a bot's hand. Once every Seat is human, the queue moves
// by Rotation: the last Game's Joker gives their Seat to the front of the
// queue, unless they're still protected.
//
// A human Seat records the Game it was first dealt into; a Seat from an
// older host without it counts as long-held (it can be rotated out).
export type Slot =
  | { kind: "human"; userId: string; seatedAtGame?: number }
  | { kind: "bot"; strategy: StrategyName };

export type Occupancy = readonly [Slot, Slot, Slot, Slot];

// The Seats plus the Players queued for the next deal, oldest first.
export type Seating = { occupancy: Occupancy; queue: ReadonlyArray<string> };

export type SeatingResult =
  | { ok: true; seating: Seating }
  | { ok: false; reason: "already_seated" | "already_queued" | "queue_full" | "not_seated" };

// A Player's Seat in the Game being dealt, or the next one if between Games.
export type ClaimContext = { gameInProgress: boolean; nextGame: number };

// Games a Player plays in their Seat before a Joker finish can rotate them
// out: the first Game is safe, the second's result counts.
export const ROTATION_SAFE_GAMES = 2;

// Who gave up which Seat to whom at a deal.
export type Rotation = { seat: Seat; out: string; in: string };

// Which side of a Rotation a viewer is on. Lives here, in a module that never
// imports arktype, because arktype's precompile reads compiled JS without types
// and takes `.in` read in a module that does for a read of a Type's `.in`.
export function rotationViewer(
  rotation: Rotation,
  viewerUserId: string | null,
): "in" | "out" | "other" {
  if (viewerUserId === rotation.in) {
    return "in";
  }

  return viewerUserId === rotation.out ? "out" : "other";
}

// The seating for the next Game, and the Rotation that made it (if any).
export type DealSeating = { seating: Seating; rotation: Rotation | null };

// The Seats after the last Game: whose Joker it was (null before the first).
export type LastGame = { gameNumber: number; joker: Seat | null };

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
export function claimSeat(seating: Seating, userId: string, at: ClaimContext): SeatingResult {
  if (findHumanSeat(seating.occupancy, userId) !== null) {
    return { ok: false, reason: "already_seated" };
  }

  if (seating.queue.includes(userId)) {
    return { ok: false, reason: "already_queued" };
  }

  const open = botSeats(seating.occupancy);
  const [first] = open;

  if (!at.gameInProgress && first !== undefined && open.length > seating.queue.length) {
    return {
      ok: true,
      seating: {
        ...seating,
        occupancy: withSlot(seating.occupancy, first, seatedFor(userId, at.nextGame)),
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

// Who sits where for the next Game. Queued Players take bot Seats first,
// oldest claim first. With no bot Seat, the last Game's Joker gives their
// Seat to the front of the queue and goes to its back, unless they're still
// protected; then nobody moves. At most one Rotation per deal. The same
// Seating comes back when nothing changed.
export function seatAtDeal(seating: Seating, last: LastGame): DealSeating {
  const nextGame = last.gameNumber + 1;
  const [front, ...rest] = seating.queue;

  if (front === undefined) {
    return { seating, rotation: null };
  }

  if (botSeats(seating.occupancy).length > 0) {
    return { seating: seatQueued(seating, nextGame), rotation: null };
  }

  const jokerSlot = last.joker === null ? null : seating.occupancy[last.joker];

  if (last.joker === null || jokerSlot?.kind !== "human") {
    return { seating, rotation: null };
  }

  if (protectedGames(jokerSlot, last.gameNumber) > 0) {
    return { seating, rotation: null };
  }

  const occupancy = withSlot(seating.occupancy, last.joker, seatedFor(front, nextGame));
  const rotation = { seat: last.joker, out: jokerSlot.userId, in: front };

  return { seating: { occupancy, queue: [...rest, jokerSlot.userId] }, rotation };
}

// How many Games, from `game` on, end without a Joker finish costing this
// Seat: 1 during a Player's first Game in it, else 0. Bots are never protected.
export function protectedGames(slot: Slot, game: number): number {
  if (slot.kind === "bot") {
    return 0;
  }

  const lastSafeGame = (slot.seatedAtGame ?? 0) + ROTATION_SAFE_GAMES - 2;

  return Math.max(0, lastSafeGame - game + 1);
}

function seatedFor(userId: string, game: number): Slot {
  return { kind: "human", userId, seatedAtGame: game };
}

function seatQueued(seating: Seating, nextGame: number): Seating {
  let occupancy = seating.occupancy;
  const queue = [...seating.queue];

  for (const seat of botSeats(occupancy)) {
    const userId = queue.shift();

    if (userId === undefined) {
      break;
    }

    occupancy = withSlot(occupancy, seat, seatedFor(userId, nextGame));
  }

  return { occupancy, queue };
}
