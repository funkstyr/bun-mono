import type { OpenGame } from "./use-open-games";

const TABLE_SEATS = 4;

// A Royalty table with every Seat human: newcomers can only queue.
export function isFullTable(room: OpenGame): boolean {
  return (room.humanSeats ?? 0) >= TABLE_SEATS;
}

// The Open games rows to show, without full tables when they're hidden.
export function tablesToShow(
  rooms: ReadonlyArray<OpenGame>,
  hideFull: boolean,
): ReadonlyArray<OpenGame> {
  return hideFull ? rooms.filter((room) => !isFullTable(room)) : rooms;
}
