import { expect, test } from "vitest";

import type { LogEntry } from "../engine";
import { advanceTicker, logLine, startTicker, unreadCount } from "./ticker";

const pass: LogEntry = { tick: 0, seat: 1, action: "pass" };

const pair: LogEntry = {
  tick: 1,
  seat: 0,
  action: "play",
  hand: {
    type: "pair",
    cards: [
      { rank: 7, suit: "H" },
      { rank: 7, suit: "S" },
    ],
  },
};

test("a log line names the Seat and what it did, from the viewer's side", () => {
  expect(logLine(pass, 0)).toBe("East passed");
  expect(logLine(pair, 0)).toBe("You played Doubles 7♥ 7♠");
  expect(logLine(pair, null)).toBe("North played Doubles 7♥ 7♠");
});

test("the ticker follows whichever of the log and the chat grew last", () => {
  const start = startTicker({ log: 3, chat: 0, others: 0 });

  expect(start.newest).toBe("log");

  const chatted = advanceTicker(start, { log: 3, chat: 1, others: 1, chatVisible: false });

  expect(chatted.newest).toBe("chat");

  const played = advanceTicker(chatted, { log: 4, chat: 1, others: 1, chatVisible: false });

  expect(played.newest).toBe("log");
});

test("nothing changed keeps the same state, so a render can compare it", () => {
  const start = startTicker({ log: 3, chat: 1, others: 1 });

  expect(advanceTicker(start, { log: 3, chat: 1, others: 1, chatVisible: false })).toBe(start);
});

test("others' messages count as unread while the Chat tab isn't showing", () => {
  let ticker = startTicker({ log: 0, chat: 0, others: 0 });

  ticker = advanceTicker(ticker, { log: 0, chat: 1, others: 1, chatVisible: false });
  ticker = advanceTicker(ticker, { log: 0, chat: 2, others: 1, chatVisible: false });
  ticker = advanceTicker(ticker, { log: 0, chat: 3, others: 2, chatVisible: false });

  expect(unreadCount(ticker, 2)).toBe(2);
});

test("showing the Chat tab reads every message", () => {
  let ticker = startTicker({ log: 0, chat: 2, others: 2 });

  ticker = advanceTicker(ticker, { log: 0, chat: 4, others: 4, chatVisible: false });

  expect(unreadCount(ticker, 4)).toBe(2);

  ticker = advanceTicker(ticker, { log: 0, chat: 4, others: 4, chatVisible: true });

  expect(unreadCount(ticker, 4)).toBe(0);

  ticker = advanceTicker(ticker, { log: 0, chat: 5, others: 5, chatVisible: true });

  expect(unreadCount(ticker, 5)).toBe(0);
});

test("a chat that starts over (a reconnect's snapshot) never counts below zero", () => {
  let ticker = startTicker({ log: 0, chat: 5, others: 5 });

  ticker = advanceTicker(ticker, { log: 0, chat: 1, others: 1, chatVisible: false });

  expect(unreadCount(ticker, 1)).toBe(0);

  ticker = advanceTicker(ticker, { log: 0, chat: 2, others: 2, chatVisible: false });

  expect(unreadCount(ticker, 2)).toBe(1);
});
