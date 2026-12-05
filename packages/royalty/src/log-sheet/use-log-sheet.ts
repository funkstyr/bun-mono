import { useState } from "react";

import type { ChatLine } from "@projects/room-client/use-room-chat";

import type { LogEntry } from "../engine";
import { advanceTicker, startTicker, unreadCount } from "./ticker";
import type { TickerSource } from "./ticker";

export type LogSheetTab = "log" | "chat";

export type LogSheet = {
  open: boolean;
  setOpen: (open: boolean) => void;
  tab: LogSheetTab;
  setTab: (tab: LogSheetTab) => void;
  // Which feed the ticker shows, and how many of the others' messages wait unread.
  newest: TickerSource;
  unread: number;
  // How many messages others have sent: it keys the ticker's highlight, so each one flashes it.
  others: number;
};

// The Log/Chat sheet's state: open or not, its tab, and what the ticker shows. Others' messages
// are unread until the Chat tab shows them (opening the sheet on the Log tab reads nothing).
export function useLogSheet(
  log: ReadonlyArray<LogEntry>,
  chat: ReadonlyArray<ChatLine> | null,
): LogSheet {
  const [open, setOpen] = useState(false);

  const [tab, setTab] = useState<LogSheetTab>("log");

  const lines = chat ?? [];
  const others = lines.filter((line) => !line.mine).length;
  const counts = { log: log.length, chat: lines.length, others };

  const [ticker, setTicker] = useState(() => startTicker(counts));

  // Follows the feeds during render (React's "adjust state when props change"), so the count
  // never shows a stale number for a frame.
  const next = advanceTicker(ticker, {
    ...counts,
    chatVisible: open && chat !== null && tab === "chat",
  });

  if (next !== ticker) {
    setTicker(next);
  }

  return {
    open,
    setOpen,
    tab,
    setTab,
    newest: next.newest,
    unread: unreadCount(next, others),
    others,
  };
}
