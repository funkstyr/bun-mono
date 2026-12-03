import { describe, expect, it } from "vitest";

import { RoyaltyTable } from "./_royalty-test-utils";
import { royaltyRoomKind } from "./royalty-kind";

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

  it("frees a gone Player's Seat with a system royalty.vacate", () => {
    expect(royaltyRoomKind.vacate?.("u2", "i-1")).toEqual({
      kind: "royalty.vacate",
      payload: { userId: "u2" },
      intentId: "i-1",
    });
  });
});
