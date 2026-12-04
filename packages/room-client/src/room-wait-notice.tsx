import type { JSX } from "react";

import type { RoomConnection } from "./use-room-socket";

type RoomWaitNoticeProps = {
  connection: RoomConnection;
  // What the page says while it waits for the Room's first view.
  waiting: string;
};

// The page's place-holder until the Room's first view arrives: the game's
// waiting line, or, once tries keep failing, that the game server can't be
// reached (the socket keeps retrying, so the page recovers by itself).
export function RoomWaitNotice({ connection, waiting }: RoomWaitNoticeProps): JSX.Element {
  if (connection !== "unavailable") {
    return <p className="text-muted-foreground py-12 text-center text-sm">{waiting}</p>;
  }

  return (
    <div role="alert" className="flex flex-col items-center gap-1 py-12 text-center text-sm">
      <p className="font-medium">Can’t reach the game server right now.</p>

      <p className="text-muted-foreground">
        Still trying. If it doesn’t come back soon, try again later.
      </p>
    </div>
  );
}
