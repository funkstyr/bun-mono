import { describe, expect, it } from "vitest";

import type { RoomKindModule } from "@projects/room-protocol/room-kind";

import { chatRoomKind } from "./chat-kind";
import { registerRoomKinds, roomKindModule } from "./room-kinds";

const tictactoe: RoomKindModule = { kind: "tictactoe", reducer: { ...chatRoomKind.reducer } };

describe("roomKindModule", () => {
  it("hosts chat without any registration", () => {
    expect(roomKindModule("chat")).toBe(chatRoomKind);
  });

  it("refuses a game kind until the app registers it", () => {
    expect(() => roomKindModule("royalty")).toThrow(/royalty/);
  });

  it("returns a registered kind's module", () => {
    registerRoomKinds([tictactoe]);

    expect(roomKindModule("tictactoe")).toBe(tictactoe);
  });
});
