import { describe, expect, it } from "vitest";

import { royaltyRoomKind } from "./room";
import { RoyaltyTable } from "./room-kind/_table-harness";

describe("royaltyRoomKind", () => {
  it("a fresh table has bot Seats open and nobody seated or queued", () => {
    const table = new RoyaltyTable();

    expect(royaltyRoomKind.hasOpenSeat?.(table.state)).toBe(true);
    expect(royaltyRoomKind.table?.fill(table.state)).toEqual({ humanSeats: 0, queued: 0 });
  });

  it("counts seated Players in the table's fill", () => {
    const table = new RoyaltyTable();

    table.claim("u1");
    table.claim("u2");

    expect(royaltyRoomKind.table?.fill(table.state)).toEqual({ humanSeats: 2, queued: 0 });
  });

  it("names each seated Player by their Seat, leaving bots and the queue out", () => {
    const table = new RoyaltyTable();

    table.claim("u1");
    table.claim("u2");

    expect(royaltyRoomKind.seatHolders?.(table.state)).toEqual([
      { userId: "u1", seat: 0, name: "North" },
      { userId: "u2", seat: 1, name: "East" },
    ]);
  });

  it("frees a gone Player's Seat with a system royalty.vacate", () => {
    expect(royaltyRoomKind.vacate?.("u2", "i-1")).toEqual({
      kind: "royalty.vacate",
      payload: { userId: "u2" },
      intentId: "i-1",
    });
  });
});
