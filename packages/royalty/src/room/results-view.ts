import type { StateSnapshotPayload } from "@projects/room-protocol/royalty";

// Whether the Room will deal another Game after this one: only while a Player holds a Seat
// or waits in the queue (a table of bots stops after the Game it was started for).
export function nextDealExpected(table: StateSnapshotPayload): boolean {
  return (table.waiting ?? 0) > 0 || table.seats.some((seat) => seat.occupant.kind === "human");
}
