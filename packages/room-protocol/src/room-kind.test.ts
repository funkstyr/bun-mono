import { describe, expect, it } from "vitest";

import { isRoomKind, ROOM_KINDS } from "./room-kind";
import type { RoomSignal } from "./room-kind";

describe("isRoomKind", () => {
  it("accepts every Room kind", () => {
    expect(ROOM_KINDS.every((kind) => isRoomKind(kind))).toBe(true);
  });

  it("refuses anything else", () => {
    expect(isRoomKind("poker")).toBe(false);
    expect(isRoomKind("")).toBe(false);
  });
});

describe("RoomSignal", () => {
  it("narrows to the shared game lifecycle by kind, past any kind's own signals", () => {
    const signals: Array<RoomSignal> = [
      { kind: "game_finished", outcome: "draw", moves: 9, durationMs: 1000 },
      { kind: "royalty.move" },
    ];

    const outcomes = signals.flatMap((signal) =>
      signal.kind === "game_finished" ? [signal.outcome] : [],
    );

    expect(outcomes).toEqual(["draw"]);
  });
});
