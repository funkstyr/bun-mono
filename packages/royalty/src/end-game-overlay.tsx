import type { JSX } from "react";

import { Confetti } from "@projects/core-ui/confetti";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@projects/core-ui/dialog";

import type { Seat, Title } from "./engine";
import { SeatBadge } from "./seat/seat-badge";
import { seatName, SEATS, TITLE_LABEL } from "./seat/seat-utils";

type EndGameOverlayProps = {
  titles: Record<Seat, Title>;
  humanSeat: Seat;
  onRestart: () => void;
};

// A modal with one way out, Restart. Its content spans the viewport so the confetti can too;
// the card sits centred inside it. An agent reads every seat's title from the dialog's text.
export function EndGameOverlay({ titles, humanSeat, onRestart }: EndGameOverlayProps): JSX.Element {
  const humanTitle = titles[humanSeat];
  const isKing = humanTitle === "king";
  const isJoker = humanTitle === "joker";

  return (
    <Dialog open dismissible={false}>
      <DialogContent
        showClose={false}
        className="top-0 left-0 flex h-full max-h-none w-full max-w-none translate-x-0 translate-y-0 items-center justify-center bg-transparent p-4 ring-0"
      >
        {isKing ? <Confetti /> : null}

        <div className="bg-background relative flex w-full max-w-md flex-col gap-4 rounded-lg p-6 shadow-lg">
          <div className="flex items-center justify-between gap-3">
            <DialogTitle className="text-xl font-semibold">Game over</DialogTitle>

            {isJoker ? (
              <span className="bg-muted text-muted-foreground rounded-full px-2 py-0.5 text-xs font-medium">
                Joker — better luck next round
              </span>
            ) : null}
          </div>

          <ul className="flex flex-col gap-1 text-sm">
            {SEATS.map((seat) => {
              const title = titles[seat];
              const isHuman = seat === humanSeat;
              const muted = isHuman && !isKing;

              return (
                <li key={seat} className="flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <SeatBadge seat={seat} />
                    {seatName(seat, humanSeat)}
                  </span>

                  <span
                    className={[
                      "font-semibold",
                      muted ? "text-muted-foreground" : "",
                      isHuman && isKing ? "text-primary" : "",
                    ].join(" ")}
                  >
                    {TITLE_LABEL[title]}
                  </span>
                </li>
              );
            })}
          </ul>

          <DialogClose variant="default" action={onRestart} className="self-end">
            Restart
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}
