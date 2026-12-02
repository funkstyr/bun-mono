import { ALL_SEATS } from "./engine";
import type { Seat } from "./engine";
import type { StrategyName } from "./strategy/types";

// Who plays each Seat in a multiplayer Room: a bot running a strategy, or a
// human Player (a Room Member who claimed the Seat). Claims, releases and the
// join queue arrive with human play; for now every Room is all bots.
export type Slot = { kind: "human"; userId: string } | { kind: "bot"; strategy: StrategyName };

export type Occupancy = readonly [Slot, Slot, Slot, Slot];

// Multiplayer bots default to `hard`, so a four-Player table isn't trivial.
const ROOM_BOT: Slot = { kind: "bot", strategy: "hard" };

export function allBotOccupancy(): Occupancy {
  return [ROOM_BOT, ROOM_BOT, ROOM_BOT, ROOM_BOT];
}

export function findHumanSeat(occupancy: Occupancy, userId: string): Seat | null {
  return ALL_SEATS.find((seat) => isHeldBy(occupancy[seat], userId)) ?? null;
}

export function botSeats(occupancy: Occupancy): Array<Seat> {
  return ALL_SEATS.filter((seat) => occupancy[seat].kind === "bot");
}

function isHeldBy(slot: Slot, userId: string): boolean {
  return slot.kind === "human" && slot.userId === userId;
}
