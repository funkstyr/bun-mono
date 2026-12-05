import { cardText, handLabel } from "../card/card-labels";
import type { LogEntry, Seat } from "../engine";
import { seatName } from "../seat/seat-utils";

// Which of the two feeds the ticker shows: the play log's newest entry or the chat's newest line.
export type TickerSource = "log" | "chat";

// What the ticker has seen: how long the log and the chat were, which grew last, and how many of
// the others' chat messages the viewer has read (the Chat tab showing reads them all).
export type TickerState = {
  log: number;
  chat: number;
  read: number;
  newest: TickerSource;
};

// The feeds' lengths: log entries, chat lines, and chat lines from others (yours are never unread).
type Counts = { log: number; chat: number; others: number };

// "North played Doubles 7♥ 7♠", "You passed": one log entry as the ticker's line.
export function logLine(entry: LogEntry, viewerSeat: Seat | null): string {
  const who = seatName(entry.seat, viewerSeat);

  if (entry.action === "pass") {
    return `${who} passed`;
  }

  return `${who} played ${handLabel(entry.hand)} ${entry.hand.cards.map(cardText).join(" ")}`;
}

// The ticker on first render: everything there already counts as read.
export function startTicker({ log, chat, others }: Counts): TickerState {
  return { log, chat, read: others, newest: log === 0 && chat > 0 ? "chat" : "log" };
}

// The ticker after the feeds change. The feed that grew is the newest; while the Chat tab shows,
// every message is read. Returns `state` itself when nothing changed.
export function advanceTicker(
  state: TickerState,
  { log, chat, others, chatVisible }: Counts & { chatVisible: boolean },
): TickerState {
  const newest = chat > state.chat ? "chat" : log > state.log ? "log" : state.newest;

  // A chat that starts over (a reconnect's snapshot) can be shorter than what was read.
  const read = chatVisible ? others : Math.min(state.read, others);

  if (log === state.log && chat === state.chat && read === state.read) {
    return state;
  }

  return { log, chat, read, newest };
}

// Others' messages the viewer hasn't read yet.
export function unreadCount(state: TickerState, others: number): number {
  return Math.max(0, others - state.read);
}
