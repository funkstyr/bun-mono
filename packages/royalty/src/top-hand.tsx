import type { JSX } from "react";

import { CardFace } from "./card/card-face";
import { cardKey, handLabel } from "./card/card-labels";
import type { Hand, Seat } from "./engine";
import { SeatBadge } from "./seat/seat-badge";
import { seatName } from "./seat/seat-utils";

type TopHandProps = {
  top: Hand | null;
  lastPlayer: Seat | null;
  // The viewer's Seat, named "You"; null for a spectator.
  viewerSeat: Seat | null;
};

// On a phone (below 640px of game area) it is the Table: it fills the space between the strip
// and the dock, and its cards are drawn larger.
export function TopHand({ top, lastPlayer, viewerSeat }: TopHandProps): JSX.Element {
  return (
    <div className="border-border flex min-h-20 w-full flex-col items-center justify-center gap-2 rounded-md border-2 border-dashed px-4 py-3 @max-[40rem]:flex-1 @max-[40rem]:px-2">
      {top ? (
        <>
          <div className="flex items-center gap-2">
            {lastPlayer === null ? null : (
              <span className="text-muted-foreground flex items-center gap-1.5 text-xs">
                <SeatBadge seat={lastPlayer} size="sm" />
                Top — {seatName(lastPlayer, viewerSeat)}
              </span>
            )}

            <span className="bg-primary/10 text-primary rounded px-2 py-0.5 text-xs font-semibold">
              {handLabel(top)}
            </span>
          </div>

          <div className="flex gap-1 @max-[40rem]:flex-wrap @max-[40rem]:justify-center @max-[40rem]:*:h-18 @max-[40rem]:*:w-13 @max-[40rem]:*:text-lg">
            {top.cards.map((c) => (
              <CardFace key={cardKey(c)} card={c} />
            ))}
          </div>
        </>
      ) : (
        <span className="text-muted-foreground text-sm">No play yet</span>
      )}
    </div>
  );
}
