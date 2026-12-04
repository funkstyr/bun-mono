import { describe, expect, it } from "vitest";

import { ROOM_KINDS } from "@projects/room-protocol/room-kind";

import { roomKindModule } from "./room-kinds";

describe("roomKindModule", () => {
  it("files each kind's module under its own kind", () => {
    for (const kind of ROOM_KINDS) {
      expect(roomKindModule(kind).kind).toBe(kind);
      expect(roomKindModule(kind).reducer.kind).toBe(kind);
    }
  });
});
