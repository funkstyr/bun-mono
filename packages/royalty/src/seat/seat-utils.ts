import type { Seat, Title } from "../engine";

export const SEATS: ReadonlyArray<Seat> = [0, 1, 2, 3];

export const TITLE_LABEL: Record<Title, string> = {
  king: "King",
  queen: "Queen",
  third: "3rd",
  joker: "Joker",
};

// Each Seat's name at the table: fixed by position, so it fits a bot and a
// Player alike, and reads the same in the log, the tribute and the results.
export const SEAT_NAME: Record<Seat, string> = {
  0: "North",
  1: "East",
  2: "South",
  3: "West",
};

// "You" for the viewer's own Seat, its table name otherwise.
export const seatName = (seat: Seat, viewerSeat: Seat | null): string =>
  seat === viewerSeat ? "You" : SEAT_NAME[seat];
