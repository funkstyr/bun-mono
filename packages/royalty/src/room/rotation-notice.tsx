import type { JSX } from "react";

import type { StateSnapshotPayload } from "@projects/room-protocol/royalty";

import { SEAT_NAME } from "../seat/seat-utils";

type RotationNoticeProps = {
  rotation: NonNullable<StateSnapshotPayload["rotation"]>;
};

// What this Game's deal did to the table, from where the viewer stands: the
// last Game's Joker gave their Seat to the front of the queue.
export function RotationNotice({ rotation }: RotationNoticeProps): JSX.Element {
  return (
    <output className="bg-muted block rounded-md px-3 py-2 text-center text-sm">
      {rotationLine(rotation)}
    </output>
  );
}

function rotationLine({ seat, viewer }: RotationNoticeProps["rotation"]): string {
  if (viewer === "in") {
    return `You took the ${SEAT_NAME[seat]} Seat from the last Game's Joker. Your first Game is safe.`;
  }

  if (viewer === "out") {
    return `You finished Joker and gave up the ${SEAT_NAME[seat]} Seat. You're back in the queue.`;
  }

  return `The ${SEAT_NAME[seat]} Seat rotated: the last Game's Joker went to the queue and the next Player sat down.`;
}
