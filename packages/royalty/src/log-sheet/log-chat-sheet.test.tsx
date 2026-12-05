import { useMemo } from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";

import type { ChatLine } from "@projects/room-client/use-room-chat";

import { ALL_SEATS } from "../engine";
import type { LogEntry } from "../engine";
import { LogChatSheet } from "./log-chat-sheet";

afterEach(cleanup);

function passes(count: number): ReadonlyArray<LogEntry> {
  return Array.from({ length: count }, (_, tick) => ({
    tick,
    seat: ALL_SEATS[tick % 4] ?? 0,
    action: "pass" as const,
  }));
}

function line(id: number, mine = false): ChatLine {
  return { id: `m-${id}`, author: "Alice", text: `hello ${id}`, mine };
}

const NO_LINES: ReadonlyArray<ChatLine> = [];

const ONE_LINE: ReadonlyArray<ChatLine> = [line(1)];

// Two from Alice, one of mine between them.
const MIXED_LINES: ReadonlyArray<ChatLine> = [line(1), line(2, true), line(3)];

function Table({ log, lines }: { log: ReadonlyArray<LogEntry>; lines?: ReadonlyArray<ChatLine> }) {
  const chat = useMemo(() => (lines ? { lines, panel: <p>Chat panel</p> } : undefined), [lines]);

  return (
    <>
      <p>The Table</p>

      <div data-royalty-dock>
        <LogChatSheet log={log} humanSeat={0} chat={chat} />

        <button type="button">Pass</button>
      </div>
    </>
  );
}

function ticker(): HTMLElement {
  return screen.getByRole("button", { name: /^Log/ });
}

// The sheet arms its outside-press listener a frame after it opens.
async function settle() {
  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 50);
    });
  });
}

test("the ticker shows the newest play log entry, then a chat line once one arrives", () => {
  const { rerender } = render(<Table log={passes(2)} lines={NO_LINES} />);

  expect(ticker().textContent).toContain("East passed");

  rerender(<Table log={passes(2)} lines={ONE_LINE} />);

  expect(ticker().textContent).toContain("Alice: hello 1");

  rerender(<Table log={passes(3)} lines={ONE_LINE} />);

  expect(ticker().textContent).toContain("South passed");
});

test("others' messages count as unread until the Chat tab opens, not just the sheet", () => {
  const { rerender } = render(<Table log={passes(1)} lines={NO_LINES} />);

  rerender(<Table log={passes(1)} lines={MIXED_LINES} />);

  expect(ticker().textContent).toMatch(/2 unread$/);

  fireEvent.click(ticker());

  const sheet = screen.getByRole("dialog", { name: "Log and chat" });

  expect(within(sheet).getByRole("tab", { name: /^Chat 2 ?unread$/ })).toBeTruthy();

  fireEvent.click(within(sheet).getByRole("tab", { name: /Chat/ }));

  expect(within(sheet).getByText("Chat panel")).toBeTruthy();
  expect(ticker().textContent).not.toMatch(/unread/);
});

test("solo shows the log alone, with no Chat tab", () => {
  render(<Table log={passes(1)} />);

  fireEvent.click(ticker());

  const sheet = screen.getByRole("dialog", { name: "Play log" });

  expect(within(sheet).queryByRole("tab")).toBeNull();
  expect(within(sheet).getAllByRole("listitem")).toHaveLength(1);
});

test("the log shows its newest 20 entries, and every one after Show all", () => {
  render(<Table log={passes(25)} />);

  fireEvent.click(ticker());

  const entries = screen.getByRole("region", { name: "Play log entries" });

  expect(within(entries).getAllByRole("listitem")).toHaveLength(20);
  expect(within(entries).getByText("25.")).toBeTruthy();

  fireEvent.click(within(entries).getByRole("button", { name: "Show all 25" }));

  expect(within(entries).getAllByRole("listitem")).toHaveLength(25);
});

test("a press on the Table closes the sheet", async () => {
  render(<Table log={passes(1)} />);

  fireEvent.click(ticker());
  await settle();

  const table = screen.getByText("The Table");

  fireEvent.pointerDown(table);
  fireEvent.mouseDown(table);
  fireEvent.pointerUp(table);
  fireEvent.click(table);

  await settle();

  expect(screen.queryByRole("dialog", { name: "Play log" })).toBeNull();
});

test("a press on the dock (a card, Pass/Play) keeps the sheet open", async () => {
  render(<Table log={passes(1)} />);

  fireEvent.click(ticker());
  await settle();

  const pass = screen.getByRole("button", { name: "Pass" });

  fireEvent.pointerDown(pass);
  fireEvent.mouseDown(pass);
  fireEvent.pointerUp(pass);
  fireEvent.click(pass);

  await settle();

  expect(screen.getByRole("dialog", { name: "Play log" })).toBeTruthy();
});
