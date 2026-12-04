import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

import { createAgent } from "@projects/core-ui/ui-agent";

import { ChatPanel } from "./chat-panel";
import type { ChatActions, RoomChat } from "./use-room-chat";

const agent = createAgent();

afterEach(cleanup);

function noop() {}

const chat: RoomChat = {
  myUserId: "alice",
  myRole: "member",
  spectatorReason: null,
  sessionExpired: false,
  spectatorCount: 0,
  members: [
    { userId: "alice", slot: 0, displayName: "Alice", online: true, lastSeenAt: null },
    { userId: "bob", slot: 1, displayName: "Bob", online: true, lastSeenAt: null },
  ],
  displayNamesByUserId: { alice: "Alice", bob: "Bob" },
  timeline: [
    {
      kind: "chat.message_sent",
      payload: { text: "good luck" },
      id: "m-1",
      ts: 0,
      position: 0,
      from: "bob",
      durable: true,
    },
  ],
  typingUserIds: ["bob"],
  onEvent: noop,
};

const spectating: RoomChat = { ...chat, myRole: "spectator", myUserId: null };

const memberActions: ChatActions = { sendMessage: noop, sendTypingPing: noop };

const sendMessage = vi.fn<(text: string) => void>();

const sending: ChatActions = { sendMessage, sendTypingPing: noop };

test("a Member sees the messages, who's typing, and the input", () => {
  render(
    <ChatPanel chat={chat} actions={memberActions} connected>
      footer
    </ChatPanel>,
  );

  expect(screen.getByText("good luck")).toBeTruthy();
  expect(screen.getByText("Bob is typing…")).toBeTruthy();
  expect(screen.getByLabelText("Message")).toBeTruthy();
  expect(screen.queryByText("footer")).toBeNull();
});

test("a Spectator reads the messages and sees the footer instead of the input", () => {
  render(
    <ChatPanel chat={spectating} actions={memberActions} connected>
      footer
    </ChatPanel>,
  );

  expect(screen.getByText("good luck")).toBeTruthy();
  expect(screen.getByText("footer")).toBeTruthy();
  expect(screen.queryByLabelText("Message")).toBeNull();
});

test("a viewer who can't send yet sees the input disabled, with why", () => {
  render(
    <ChatPanel chat={chat} actions={memberActions} connected sendBlocked="Take a Seat to chat.">
      footer
    </ChatPanel>,
  );

  const input = screen.getByLabelText<HTMLTextAreaElement>("Message");

  expect(input.disabled).toBe(true);
  expect(input.placeholder).toBe("Take a Seat to chat.");
  expect(screen.getByText("Take a Seat to chat.")).toBeTruthy();
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Send" }).disabled).toBe(true);
  expect(screen.getByText("good luck")).toBeTruthy();
});

test("an agent types a message and sends it", async () => {
  render(
    <ChatPanel chat={chat} actions={sending} connected>
      {null}
    </ChatPanel>,
  );

  const result = await agent.act({
    steps: [
      { ref: "Message", action: "setValue", args: ["  hello room  "] },
      { ref: "Send", action: "press" },
    ],
  });

  expect(result.error?.message).toBeUndefined();
  expect(sendMessage).toHaveBeenCalledWith("hello room");
  expect(screen.getByLabelText<HTMLTextAreaElement>("Message").value).toBe("");
});

const base = { ts: 0, from: null, durable: true } as const;

const comings: RoomChat = {
  ...chat,
  typingUserIds: [],
  timeline: [
    {
      ...base,
      kind: "room.member_joined",
      payload: { userId: "carol", slot: 2, displayName: "Carol" },
      id: "j",
      position: 1,
    },
    {
      ...base,
      kind: "room.member_left",
      payload: { userId: "bob", slot: 1, reason: "left" },
      id: "l",
      position: 2,
    },
    {
      ...base,
      kind: "room.member_left",
      payload: { userId: "dave", slot: 3, reason: "ttl_expired" },
      id: "t",
      position: 3,
    },
  ],
};

test("the timeline tells of Members joining and leaving", () => {
  render(
    <ChatPanel chat={comings} actions={memberActions} connected>
      {null}
    </ChatPanel>,
  );

  expect(screen.getByText("— Carol joined")).toBeTruthy();
  expect(screen.getByText("— Bob left the Room")).toBeTruthy();
  expect(screen.getByText("— slot 3's slot reopened after 24h idle")).toBeTruthy();
});

function said(from: string, text: string, position: number): RoomChat["timeline"][number] {
  return {
    kind: "chat.message_sent",
    payload: { text },
    id: `m-${from}-${position}`,
    ts: 0,
    position,
    from,
    durable: true,
  };
}

function chatWith(
  timeline: RoomChat["timeline"],
  displayNamesByUserId: RoomChat["displayNamesByUserId"],
): RoomChat {
  return { ...chat, typingUserIds: [], timeline, displayNamesByUserId };
}

function renderTimeline(timeline: RoomChat["timeline"], names: RoomChat["displayNamesByUserId"]) {
  render(
    <ChatPanel chat={chatWith(timeline, names)} actions={memberActions} connected>
      {null}
    </ChatPanel>,
  );
}

test("each message names its sender by display name, not by user id", () => {
  renderTimeline([said("user-bob-0123456789", "good luck", 0)], {
    "user-bob-0123456789": "Bob",
  });

  expect(screen.getByText("Bob")).toBeTruthy();
  expect(screen.queryByText("user-bob")).toBeNull();
});

test("a sender the Room no longer remembers reads as a former member", () => {
  renderTimeline([said("user-gone-0123456789", "bye", 0)], {});

  expect(screen.getByText("Former member")).toBeTruthy();
  expect(screen.queryByText(/user-gon/)).toBeNull();
});
