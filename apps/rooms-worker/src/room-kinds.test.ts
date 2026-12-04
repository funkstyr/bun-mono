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

  it("lets a Royalty Room take chat, with chat's send budget and typing debounce", () => {
    const policy = moduleFor("royalty").intentPolicy;

    expect(policy?.rateLimits?.map((l) => l.reason)).toContain("rate_limit_send_message");
    expect(policy?.debounced?.eventKind).toBe("chat.typing");
  });

  it("keeps chat out of tic-tac-toe", () => {
    expect(moduleFor("tictactoe").intentPolicy?.debounced).toBeUndefined();
  });
});
