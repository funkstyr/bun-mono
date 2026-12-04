import { describe, expect, it } from "vitest";

import type {
  ActorIntent,
  ReducerContext,
  RoomKindModule,
} from "@projects/room-protocol/room-kind";
import { royaltyRoomKind } from "@projects/royalty/room";

import { chatRoomKind } from "./chat-kind";
import { hostedModule, registerRoomKinds, roomKindModule } from "./room-kinds";

const tictactoe: RoomKindModule = { kind: "tictactoe", reducer: { ...chatRoomKind.reducer } };

const ctx: ReducerContext = { now: () => 0, nextEventId: () => "e", fromUserId: "alice" };

const say: ActorIntent = { kind: "chat.send_message", payload: { text: "hi" }, intentId: "i" };

const room = {
  id: "r",
  slug: "s",
  name: null,
  createdBy: "alice",
  createdAt: 0,
} as const;

function accepts(module: RoomKindModule, intent: ActorIntent, kind: typeof module.kind): boolean {
  const state = module.reducer.initialState({ ...room, kind });

  return module.reducer.handle(state, intent, ctx).ok;
}

describe("roomKindModule", () => {
  it("hosts chat without any registration", () => {
    const chat = roomKindModule("chat");

    expect(chat.kind).toBe("chat");
    expect(accepts(chat, say, "chat")).toBe(true);
  });

  it("refuses a game kind until the app registers it", () => {
    expect(() => roomKindModule("royalty")).toThrow(/royalty/);
  });

  it("runs a registered kind's module, refusing chat in a kind that doesn't take it", () => {
    registerRoomKinds([tictactoe]);

    const module = roomKindModule("tictactoe");

    expect(module.kind).toBe("tictactoe");
    expect(accepts(module, say, "tictactoe")).toBe(false);
  });

  it("lets a Royalty Room take chat alongside its own intents", () => {
    registerRoomKinds([royaltyRoomKind]);

    const module = roomKindModule("royalty");
    const start: ActorIntent = { kind: "royalty.start", payload: {}, intentId: "s" };

    expect(accepts(module, say, "royalty")).toBe(true);
    expect(accepts(module, start, "royalty")).toBe(true);
    expect(module.intentPolicy?.rateLimits).toEqual([
      ...(royaltyRoomKind.intentPolicy?.rateLimits ?? []),
      ...(chatRoomKind.intentPolicy?.rateLimits ?? []),
    ]);
  });

  it("returns the same module for a kind until it is registered again", () => {
    const first = roomKindModule("chat");

    expect(roomKindModule("chat")).toBe(first);
  });
});

describe("hostedModule", () => {
  it("adds chat to a Royalty module without registering it (the rooms-worker's guest Rooms)", () => {
    const module = hostedModule(royaltyRoomKind);

    expect(module.kind).toBe("royalty");
    expect(accepts(module, say, "royalty")).toBe(true);
  });

  it("leaves chat out of a Royalty module when the host has it off", () => {
    const module = hostedModule(royaltyRoomKind, { chat: false });

    expect(module.kind).toBe("royalty");
    expect(accepts(module, say, "royalty")).toBe(false);
  });

  it("adds nothing to a kind that doesn't take chat", () => {
    expect(accepts(hostedModule(tictactoe), say, "tictactoe")).toBe(false);
  });
});
