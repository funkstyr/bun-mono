import type { JSX } from "react";

import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@projects/core-ui/collapsible";

import { cardKey, handLabel, isRedSuit, rankLabel, SUIT_LABEL } from "./card/card-labels";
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
        {log.length === 0 ? (
          <p className="text-muted-foreground px-3 pb-3 text-xs">No plays yet.</p>
        ) : (
          <ol
            reversed
            className="flex max-h-[70vh] flex-col gap-1 overflow-y-auto px-3 pb-3 text-xs"
          >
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
                            isRedSuit(c.suit) ? "text-red-600" : "text-foreground",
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
        )}
      </CollapsiblePanel>
    </Collapsible>
  );
}
