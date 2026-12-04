import type { JSX } from "react";

import { Button } from "@projects/core-ui/button";
import { ROYALTY_QUEUE_CAP } from "@projects/room-protocol/limits";
import type { StateSnapshotPayload } from "@projects/room-protocol/royalty";

import { SEAT_NAME } from "../seat/seat-utils";

type SeatControlsProps = {
  table: StateSnapshotPayload;
  onClaim: () => void;
  onRelease: () => void;
  onStart: () => void;
};

// Where the viewer stands at the Table. Seated: playing, and can leave.
// Queued: their place in line, and can leave it. Watching: take a free bot
// Seat, join the queue when every Seat is taken, or just watch once the
// queue is full.
type Standing = "seated" | "queued" | "can_sit" | "can_queue" | "queue_full";

export function SeatControls({
  table,
  onClaim,
  onRelease,
  onStart,
}: SeatControlsProps): JSX.Element {
  const standing = standingOf(table);
  const lobby = table.phase === "waiting";

  return (
    <div className="flex flex-wrap items-center justify-center gap-3 text-sm">
      <p className="text-muted-foreground">{statusLine(table, standing)}</p>

      {standing === "can_sit" ? <Button onClick={onClaim}>Take a seat</Button> : null}

      {standing === "can_queue" ? <Button onClick={onClaim}>Join queue</Button> : null}

      {standing === "seated" || standing === "queued" ? (
        <Button variant="outline" onClick={onRelease}>
          {standing === "queued" ? "Leave queue" : "Leave seat"}
        </Button>
      ) : null}

      {lobby ? <Button onClick={onStart}>Deal the first Game</Button> : null}
    </div>
  );
}

function standingOf(table: StateSnapshotPayload): Standing {
  if (table.mySeat !== null) {
    return "seated";
  }

  if (table.queued === true) {
    return "queued";
  }

  const waiting = table.waiting ?? 0;
  const openSeats = table.seats.filter((s) => s.occupant.kind === "bot").length;

  if (openSeats > waiting) {
    return "can_sit";
  }

  return waiting >= ROYALTY_QUEUE_CAP ? "queue_full" : "can_queue";
}

function statusLine(table: StateSnapshotPayload, standing: Standing): string {
  if (standing === "seated" && table.mySeat !== null) {
    const seat = SEAT_NAME[table.mySeat];

    return table.phase === "waiting"
      ? `You're in the ${seat} Seat. Deal when everyone's sitting.`
      : `You're playing the ${seat} Seat.`;
  }

  if (standing === "queued") {
    return queuedLine(table.queuePosition ?? null);
  }

  if (standing === "can_sit") {
    return table.phase === "playing"
      ? "Watching. Take a seat to join from the next Game."
      : "Watching. Take a seat to play.";
  }

  return standing === "can_queue"
    ? "Every Seat is taken. Join the queue to play when one frees up."
    : "The queue is full, so you're watching.";
}

// A host too old to send a position still says the Player is queued.
function queuedLine(position: number | null): string {
  return position === null
    ? "You're in the queue for a Seat."
    : `You're #${position} in the queue for a Seat.`;
}
