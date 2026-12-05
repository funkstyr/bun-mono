import { useCallback, useState } from "react";
import type { ComponentProps, JSX, ReactNode } from "react";

import { Badge } from "@projects/core-ui/badge";
import { Button } from "@projects/core-ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@projects/core-ui/sheet";
import type { SheetHeight } from "@projects/core-ui/sheet";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@projects/core-ui/tabs";
import type { ChatLine } from "@projects/room-client/use-room-chat";

import type { LogEntry, Seat } from "../engine";
import { PlayLogEntries } from "../play-log";
import { logLine } from "./ticker";
import { useDockInset } from "./use-dock-inset";
import { useLogSheet } from "./use-log-sheet";
import type { LogSheetTab } from "./use-log-sheet";

// The log shows this many of its newest entries until "Show all".
const LOG_PREVIEW = 20;

const HEIGHTS: ReadonlyArray<SheetHeight> = ["half", "full"];

// A Room's chat, where the Room has one: its messages as lines (for the ticker and the unread
// count) and its panel (the timeline and the input), shown in the Chat tab.
export type RoyaltyChat = {
  lines: ReadonlyArray<ChatLine>;
  panel: ReactNode;
};

type LogChatSheetProps = {
  log: ReadonlyArray<LogEntry>;
  humanSeat: Seat | null;
  // Absent: the log alone (solo, or a Room without chat).
  chat?: RoyaltyChat | undefined;
};

type OpenChange = NonNullable<ComponentProps<typeof Sheet>["onOpenChange"]>;

// Below 640px of game area, the play log and a Room's chat live in a sheet, opened from a one-line
// ticker at the top of the dock: the newest play, pass or chat line, and the unread chat count. The
// sheet rests on top of the dock and isn't modal, so the hand and Pass/Play stay usable while it's
// open. Wider, the ticker hides and the side panels show instead.
export function LogChatSheet({ log, humanSeat, chat }: LogChatSheetProps): JSX.Element {
  const sheet = useLogSheet(log, chat?.lines ?? null);

  const [ticker, setTicker] = useState<HTMLDivElement | null>(null);

  useDockInset(ticker);

  const { setOpen, setTab } = sheet;

  const onTabChange = useCallback((tab: LogSheetTab | null) => setTab(tab ?? "log"), [setTab]);

  // A press on the Table closes the sheet; one on the dock (a card, Pass/Play) leaves it open.
  const onOpenChange = useCallback<OpenChange>(
    (open, details) => {
      const target = details.event?.target;

      if (
        !open &&
        details.reason === "outside-press" &&
        target instanceof Element &&
        target.closest("[data-royalty-dock]") !== null
      ) {
        details.cancel();

        return;
      }

      setOpen(open);
    },
    [setOpen],
  );

  const title = chat ? "Log and chat" : "Play log";

  return (
    // The sheet rests on top of the dock: `styles.css` ends its viewport at `--dock-inset` (set by
    // `useDockInset`) and clips it there, so as it slides it passes behind the dock, never over it.
    <div ref={setTicker} data-log-ticker className="w-full @min-[40rem]:hidden">
      <Sheet
        open={sheet.open}
        onOpenChange={onOpenChange}
        heights={HEIGHTS}
        modal={false}
        closeOnOutsidePress
      >
        <SheetTrigger
          variant="outline"
          className="relative h-9 w-full justify-start gap-2 overflow-hidden px-3 text-left font-normal"
        >
          {sheet.unread > 0 ? (
            <span
              key={sheet.others}
              aria-hidden="true"
              className="log-ticker-flash bg-primary/20 pointer-events-none absolute inset-0"
            />
          ) : null}

          <span className="text-muted-foreground shrink-0 text-xs font-medium">
            {chat ? "Log · Chat" : "Log"}
            <span className="sr-only">:</span>
          </span>

          <span className="min-w-0 flex-1 truncate">
            {tickerText(sheet.newest, log, humanSeat, chat?.lines)}
          </span>

          <UnreadBadge count={sheet.unread} />
        </SheetTrigger>

        <SheetContent className="h-[calc(100dvh-2rem-var(--dock-inset,0px))]">
          <SheetHeader>
            <SheetTitle>{title}</SheetTitle>
          </SheetHeader>

          {chat ? (
            <Tabs
              value={sheet.tab}
              onValueChange={onTabChange}
              className="flex min-h-0 flex-1 flex-col"
            >
              <TabsList>
                <TabsTab value="log">Log</TabsTab>

                <TabsTab value="chat">
                  Chat <UnreadBadge count={sheet.unread} />
                </TabsTab>
              </TabsList>

              <TabsPanel value="log" className="flex min-h-0 flex-1 flex-col pt-2">
                <LogTab log={log} humanSeat={humanSeat} />
              </TabsPanel>

              <TabsPanel value="chat" className="-mx-4 flex min-h-0 flex-1 flex-col">
                {chat.panel}
              </TabsPanel>
            </Tabs>
          ) : (
            <LogTab log={log} humanSeat={humanSeat} />
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function tickerText(
  newest: "log" | "chat",
  log: ReadonlyArray<LogEntry>,
  humanSeat: Seat | null,
  lines: ReadonlyArray<ChatLine> | undefined,
): string {
  const entry = log.at(-1);
  const line = lines?.at(-1);

  if (line && (newest === "chat" || !entry)) {
    return `${line.mine ? "You" : line.author}: ${line.text}`;
  }

  return entry ? logLine(entry, humanSeat) : "No plays yet";
}

function UnreadBadge({ count }: { count: number }): JSX.Element | null {
  if (count === 0) {
    return null;
  }

  return (
    <Badge className="tabular-nums">
      {count}
      <span className="sr-only"> unread</span>
    </Badge>
  );
}

// The newest 20 entries, then all of them on "Show all".
function LogTab({ log, humanSeat }: { log: ReadonlyArray<LogEntry>; humanSeat: Seat | null }) {
  const [showAll, setShowAll] = useState(false);

  const onShowAll = useCallback(() => setShowAll(true), []);

  const hidden = showAll ? 0 : Math.max(0, log.length - LOG_PREVIEW);

  return (
    <section
      aria-label="Play log entries"
      // A scrolling region takes focus so keyboard users can scroll it (axe:
      // scrollable-region-focusable).
      // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a scrolling region must be focusable
      tabIndex={0}
      className="-mx-4 min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-2 outline-none"
    >
      <PlayLogEntries log={log.slice(hidden)} humanSeat={humanSeat} />

      {hidden > 0 ? (
        <Button variant="ghost" size="sm" className="mt-2 w-full" onClick={onShowAll}>
          Show all {log.length}
        </Button>
      ) : null}
    </section>
  );
}
