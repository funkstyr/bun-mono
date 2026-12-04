import { expect, test } from "vitest";

import { SEATS, seatName } from "./seat-utils";

test("a Seat is named by position, and the viewer's own Seat is You", () => {
  expect(SEATS.map((seat) => seatName(seat, 2))).toEqual(["North", "East", "You", "West"]);
});

test("a spectator sees every Seat by its position", () => {
  expect(seatName(2, null)).toBe("South");
});
