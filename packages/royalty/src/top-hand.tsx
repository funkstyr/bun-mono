import { useMemo } from "react";
import type { CSSProperties, JSX } from "react";

import { viewTransitionName } from "@projects/core-ui/view-transition";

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
  // For a play's view transition: each card named (flying in from your fan), or the row of them
  // named for a Seat (coming from it, or going back to a Trick's winner).
  namedCards?: boolean;
  namedRow?: Seat | null;
};

// On a phone (below 640px of game area) it is the Table: it fills the space between the strip
// and the dock, and its cards are drawn larger.
export function TopHand({
  top,
  lastPlayer,
  viewerSeat,
  namedCards = false,
  namedRow = null,
}: TopHandProps): JSX.Element {
  const rowStyle = useMemo(
    (): CSSProperties | undefined =>
      namedRow === null ? undefined : { viewTransitionName: viewTransitionName("seat", namedRow) },
    [namedRow],
  );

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

          <div
            style={rowStyle}
            className="flex gap-1 @max-[40rem]:flex-wrap @max-[40rem]:justify-center @max-[40rem]:*:h-18 @max-[40rem]:*:w-13 @max-[40rem]:*:text-lg"
          >
            {top.cards.map((c) => (
              <CardFace
                key={cardKey(c)}
                card={c}
                viewTransitionName={namedCards ? viewTransitionName("card", cardKey(c)) : undefined}
              />
            ))}
          </div>
        </>
      ) : (
        // A new lead: the empty Table's line rises in (styles.css), the cue that the Trick was won.
        <span className="royalty-new-lead text-muted-foreground text-sm">No play yet</span>
      )}
    </div>
  );
}
