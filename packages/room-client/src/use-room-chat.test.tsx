import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { KnownEvent } from "@projects/room-protocol/kinds";

import { chatLines, chatRejectionCopy, useChatActions, useRoomChat } from "./use-room-chat";
import type { RoomIntent } from "./use-room-socket";

const alice = { userId: "alice", slot: 0, displayName: "Alice", online: true, lastSeenAt: null };

const snapshot: KnownEvent = {
  kind: "room.snapshot",
  payload: {
    members: [alice],
    recentEvents: [],
    spectatorCount: 1,
    yourRole: "member",
    yourSlot: 0,
    yourUserId: "alice",
  },
  id: "e-1",
  ts: 1,
  position: 0,
  from: null,
  durable: false,
};

function message(text: string, position: number): KnownEvent {
  return {
    kind: "chat.message_sent",
    payload: { text },
    id: `m-${position}`,
    ts: position,
    position,
    from: "alice",
    durable: true,
  };
}

const typing: KnownEvent = {
  kind: "chat.typing",
  payload: { userId: "bob" },
  id: "t-1",
  ts: 2,
  position: 1,
  from: "bob",
  durable: false,
};

// A Royalty Room's socket carries the Game's events too; the chat skips them.
const table: KnownEvent = {
  kind: "royalty.started",
  payload: {},
  id: "r-1",
  ts: 3,
  position: 1,
  from: "alice",
  durable: true,
};

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("useRoomChat", () => {
  it("reads who I am and the Members from the Room snapshot", () => {
    const { result } = renderHook(() => useRoomChat());

    act(() => result.current.onEvent(snapshot));

    expect(result.current).toMatchObject({
      myUserId: "alice",
      myRole: "member",
      spectatorCount: 1,
      members: [alice],
    });
  });

  it("adds chat messages to the timeline and skips a game's events", () => {
    const { result } = renderHook(() => useRoomChat());

    act(() => {
      result.current.onEvent(snapshot);
      result.current.onEvent(message("hi", 1));
      result.current.onEvent(table);
      result.current.onEvent(message("gg", 2));
    });

    expect(result.current.timeline.map((e) => e.payload)).toEqual([{ text: "hi" }, { text: "gg" }]);
  });

  it("shows who's typing until their indicator expires", () => {
    const { result } = renderHook(() => useRoomChat());

    act(() => result.current.onEvent(typing));

    expect(result.current.typingUserIds).toEqual(["bob"]);

    act(() => {
      vi.advanceTimersByTime(3000);
    });

    expect(result.current.typingUserIds).toEqual([]);
  });
});

describe("useChatActions", () => {
  it("sends a chat message", () => {
    const send = vi.fn<(intent: RoomIntent) => void>();
    const { result } = renderHook(() => useChatActions(send));

    result.current.sendMessage("hello");

    expect(send).toHaveBeenCalledWith({ kind: "chat.send_message", payload: { text: "hello" } });
  });

  it("pings typing at most once per 1.5s", () => {
    vi.setSystemTime(10_000);

    const send = vi.fn<(intent: RoomIntent) => void>();
    const { result } = renderHook(() => useChatActions(send));

    result.current.sendTypingPing();
    result.current.sendTypingPing();
    vi.setSystemTime(11_500);
    result.current.sendTypingPing();

    expect(send.mock.calls.map(([intent]) => intent.kind)).toEqual([
      "chat.typing_ping",
      "chat.typing_ping",
    ]);
  });
});

describe("chatRejectionCopy", () => {
  it("explains the send budget and leaves other reasons to the Room", () => {
    expect(chatRejectionCopy("rate_limit_send_message")).toMatch(/5 messages per 10s/);
    expect(chatRejectionCopy("not_your_turn")).toBeNull();
  });

  it("tells a guest without a Seat to take one to chat", () => {
    expect(chatRejectionCopy("seat_required")).toMatch(/Take a Seat to chat/);
  });
});

describe("chatLines", () => {
  it("names each message's sender, marks mine and skips joins", () => {
    const { result } = renderHook(() => useRoomChat());

    act(() => {
      result.current.onEvent(snapshot);
      result.current.onEvent(message("hi", 1));
      result.current.onEvent({ ...message("hey", 2), from: "bob" });
    });

    expect(chatLines({ ...result.current, myUserId: "bob" })).toEqual([
      { id: "m-1", author: "Alice", text: "hi", mine: false },
      { id: "m-2", author: "Former member", text: "hey", mine: true },
    ]);
  });
});
