import { describe, expect, it } from "vitest";

import { moduleFor, roomKindOf } from "./room-kinds";

describe("roomKindOf", () => {
  it("knows the kinds this Worker hosts and nothing else", () => {
    expect(roomKindOf("tictactoe")).toBe("tictactoe");
    expect(roomKindOf("royalty")).toBe("royalty");
    expect(roomKindOf("chat")).toBeNull();
    expect(roomKindOf(null)).toBeNull();
  });
});

describe("moduleFor", () => {
  it("hands back each hosted kind's module from its game package", () => {
    expect(moduleFor("royalty").kind).toBe("royalty");
    expect(moduleFor("tictactoe").kind).toBe("tictactoe");
  });
});
