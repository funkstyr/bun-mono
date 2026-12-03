import { expect, it } from "vitest";

import { tablesToShow } from "./open-game-tables";

const table = (slug: string, humanSeats: number, queued = 0) => ({
  slug,
  kind: "royalty",
  waitingSince: 0,
  humanSeats,
  queued,
});

const rooms = [table("one", 1), table("full", 4, 2), table("three", 3)];

it("shows every table when full ones aren't hidden", () => {
  expect(tablesToShow(rooms, false)).toEqual(rooms);
});

it("hides only tables with four human Seats", () => {
  expect(tablesToShow(rooms, true).map((r) => r.slug)).toEqual(["one", "three"]);
});
