import { describe, expect, it } from "vitest";

import type { RoomRow } from "@projects/room-server/types";

import { roomKindOf, runtimeFor } from "./room-kinds";

function roomOf(kind: RoomRow["kind"]): RoomRow {
  return { id: "r-1", slug: "r-1", kind, name: null, createdBy: "g-1", createdAt: 0 };
}

describe("roomKindOf", () => {
  it("knows the kinds this Worker hosts and nothing else", () => {
    expect(roomKindOf("tictactoe")).toBe("tictactoe");
    expect(roomKindOf("royalty")).toBe("royalty");
    expect(roomKindOf("chat")).toBeNull();
    expect(roomKindOf(null)).toBeNull();
  });
});

describe("tic-tac-toe runtime", () => {
  it("has an open seat until O is claimed", () => {
    const runtime = runtimeFor("tictactoe");

    expect(runtime.hasOpenSeat(runtime.reducer.initialState(roomOf("tictactoe")))).toBe(true);
  });
});

describe("Royalty runtime", () => {
  const runtime = runtimeFor("royalty");
  const lobby = runtime.reducer.initialState(roomOf("royalty"));

  it("a fresh table has bot Seats open and nobody seated or queued", () => {
    expect(runtime.hasOpenSeat(lobby)).toBe(true);
    expect(runtime.fill?.(lobby)).toEqual({ humanSeats: 0, queued: 0 });
  });

  it("frees a gone guest's Seat with a system royalty.vacate", () => {
    expect(runtime.vacate?.("g-2", "i-1")).toEqual({
      kind: "royalty.vacate",
      payload: { userId: "g-2" },
      intentId: "i-1",
    });
  });
});
