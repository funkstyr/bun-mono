import type { JSX } from "react";

import { Button } from "@projects/core-ui/button";
import type { StateSnapshotPayload } from "@projects/room-protocol/royalty";

type SeatControlsProps = {
  table: StateSnapshotPayload;
  onClaim: () => void;
  onRelease: () => void;
  onStart: () => void;
};

// Where the viewer stands at the Table, and what they can do about it: take
// a Seat (now in the lobby or between Games, else at the next deal), give it
// back, or deal the first Game.
export function SeatControls({
  table,
  onClaim,
  onRelease,
  onStart,
}: SeatControlsProps): JSX.Element {
  const seated = table.mySeat !== null;
  const queued = table.queued === true;
  const openSeats = table.seats.filter((s) => s.occupant.kind === "bot").length;
  const canClaim = !seated && !queued && openSeats > (table.waiting ?? 0);
  const lobby = table.phase === "waiting";

  return (
    <div className="flex flex-wrap items-center justify-center gap-3 text-sm">
      <p className="text-muted-foreground">{statusLine(table, seated, queued, canClaim)}</p>

      {canClaim ? <Button onClick={onClaim}>Take a seat</Button> : null}

      {seated || queued ? (
        <Button variant="outline" onClick={onRelease}>
          {queued ? "Cancel joining" : "Leave seat"}
        </Button>
      ) : null}

      {lobby ? <Button onClick={onStart}>Deal the first Game</Button> : null}
    </div>
  );
}

function statusLine(
  table: StateSnapshotPayload,
  seated: boolean,
  queued: boolean,
  canClaim: boolean,
): string {
  if (seated) {
    return table.phase === "waiting"
      ? `You're in Seat ${table.mySeat}. Deal when everyone's sitting.`
      : `You're playing Seat ${table.mySeat}.`;
  }

  if (queued) {
    return "You'll take a Seat when the next Game is dealt.";
  }

  if (canClaim) {
    return table.phase === "playing"
      ? "Watching. Take a seat to join from the next Game."
      : "Watching. Take a seat to play.";
  }

  return "Every Seat is taken: you're watching.";
}
