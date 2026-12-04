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
