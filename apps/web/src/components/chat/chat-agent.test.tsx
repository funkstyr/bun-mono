import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

import { createAgent } from "@projects/core-ui/ui-agent";

import { CapDialog } from "./cap-dialog";
import { LeaveRoomDialog } from "./leave-room-dialog";
import { MessageInput } from "./message-input";

const agent = createAgent();

afterEach(cleanup);

function noop() {}

const capData = {
  cap: 2,
  memberships: [
    { slug: "aaaaaa111", name: "Book club", lastEventAt: null },
    { slug: "bbbbbb222", name: null, lastEventAt: null },
  ],
};

test("an agent types a message and sends it", async () => {
  const onSend = vi.fn<(text: string) => void>();

  render(<MessageInput onSend={onSend} onTyping={noop} disabled={false} />);

  const result = await agent.act({
    steps: [
      { ref: "Message", action: "setValue", args: ["  hello room  "] },
      { ref: "Send", action: "press" },
    ],
  });

  expect(result.error?.message).toBeUndefined();
  expect(onSend).toHaveBeenCalledWith("hello room");
  expect(screen.getByLabelText<HTMLTextAreaElement>("Message").value).toBe("");
});

test("an agent leaves a room through the confirmation", async () => {
  const onLeave = vi.fn<() => Promise<void>>(() => Promise.resolve());

  render(<LeaveRoomDialog onLeave={onLeave} />);

  const result = await agent.act({
    steps: [
      { ref: "Leave Room", action: "press" },
      { ref: "Leave this Room?", action: "press", args: ["Leave Room"] },
    ],
  });

  expect(result.error?.message).toBeUndefined();
  expect(onLeave).toHaveBeenCalledOnce();
});

test("an agent frees a slot from the membership cap dialog", async () => {
  const onLeave = vi.fn<(slug: string) => void>();

  render(<CapDialog data={capData} onOpenChange={noop} onLeave={onLeave} leavingSlug={null} />);

  const result = await agent.act({
    steps: [{ ref: "Leave Room bbbbbb", action: "press" }],
  });

  expect(result.error?.message).toBeUndefined();
  expect(onLeave).toHaveBeenCalledWith("bbbbbb222");
});
