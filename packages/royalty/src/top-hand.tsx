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

export function TopHand({ top, lastPlayer, viewerSeat }: TopHandProps): JSX.Element {
  return (
    <div className="border-border flex min-h-20 w-full flex-col items-center justify-center gap-2 rounded-md border-2 border-dashed px-4 py-3">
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

          <div className="flex gap-1">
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
