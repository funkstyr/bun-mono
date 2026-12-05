import type { JSX } from "react";

import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@projects/core-ui/collapsible";

import { cardKey, handLabel, rankLabel, SUIT_LABEL, suitClassName } from "./card/card-labels";
import type { LogEntry, Seat } from "./engine";
import { SeatBadge } from "./seat/seat-badge";
import { seatName } from "./seat/seat-utils";

type PlayLogProps = {
  log: ReadonlyArray<LogEntry>;
  humanSeat: Seat | null;
};

export function PlayLog({ log, humanSeat }: PlayLogProps): JSX.Element {
  return (
    <Collapsible defaultOpen className="border-border w-full rounded-md border">
      <CollapsibleTrigger>
        <span>
          Play log{" "}
          <span className="text-muted-foreground ml-1 text-xs tabular-nums">({log.length})</span>
        </span>
      </CollapsibleTrigger>

      <CollapsiblePanel>
        <PlayLogEntries
          log={log}
          humanSeat={humanSeat}
          className="max-h-[70vh] overflow-y-auto px-3 pb-3"
        />
      </CollapsiblePanel>
    </Collapsible>
  );
}

type PlayLogEntriesProps = PlayLogProps & {
  className?: string | undefined;
};

// The log's entries, newest first (or "No plays yet."): beside the Table on a wide screen, and in
// the Log tab of a phone's sheet.
export function PlayLogEntries({
  log,
  humanSeat,
  className = "",
}: PlayLogEntriesProps): JSX.Element {
  if (log.length === 0) {
    return <p className={`text-muted-foreground text-xs ${className}`}>No plays yet.</p>;
  }

  return (
    <ol reversed className={`flex flex-col gap-1 text-xs ${className}`}>
      {log.toReversed().map((entry) => (
        <li key={entry.tick} className="flex flex-wrap items-center gap-1.5">
          <span className="text-muted-foreground w-6 tabular-nums">{entry.tick + 1}.</span>
          <span className="flex shrink-0 items-center gap-1">
            <SeatBadge seat={entry.seat} size="sm" />
            {seatName(entry.seat, humanSeat)}
          </span>

          {entry.action === "pass" ? (
            <span className="text-muted-foreground ml-auto">Pass</span>
          ) : (
            <>
              <span className="bg-primary/10 text-primary rounded px-1.5 py-0.5 text-[10px] font-semibold">
                {handLabel(entry.hand)}
              </span>

              <span className="ml-auto flex flex-wrap justify-end gap-1">
                {entry.hand.cards.map((c) => (
                  <span
                    key={cardKey(c)}
                    className={[
                      "border-border bg-background inline-flex items-center rounded border px-1 text-[10px] font-semibold",
                      suitClassName(c.suit),
                    ].join(" ")}
                  >
                    {rankLabel(c.rank)}
                    {SUIT_LABEL[c.suit]}
                  </span>
                ))}
              </span>
            </>
          )}
        </li>
      ))}
    </ol>
  );
}
