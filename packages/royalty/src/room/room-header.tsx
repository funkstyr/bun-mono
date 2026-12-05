import { useCallback, useState } from "react";
import type { JSX } from "react";

import { GameAction } from "@projects/core-ui/game-header";
import { ConnectionBadge } from "@projects/room-client/connection-badge";
import type { RoomConnection } from "@projects/room-client/use-room-socket";
import type { StateSnapshotPayload } from "@projects/room-protocol/royalty";

import { RoyaltyHeader } from "../royalty-header";
import { VibrateSetting } from "../vibrate/vibrate-setting";
import { CloseRoomDialog } from "./close-room-dialog";

type RoomHeaderProps = {
  table: StateSnapshotPayload | null;
  connection: RoomConnection;
  onRelease: () => void;
  onCloseRoom: () => void;
};

// A Room's header: the Game number and the connection beside the title; in the Game actions
// menu, after Rules, the host's Close Room (confirmed) and a seated Player's Leave seat and
// Vibrate setting.
export function RoomHeader({
  table,
  connection,
  onRelease,
  onCloseRoom,
}: RoomHeaderProps): JSX.Element {
  const [closeOpen, setCloseOpen] = useState(false);

  const confirmClose = useCallback(() => setCloseOpen(true), []);

  const open = table !== null && (table.closed ?? null) === null;
  const canClose = open && table.host === true;
  const seated = open && table.mySeat !== null;

  return (
    <RoyaltyHeader
      title={
        <>
          Royalty<span className="max-sm:sr-only"> — Room</span>
        </>
      }
      status={
        <>
          {table !== null && table.gameNumber > 0 ? <span>Game {table.gameNumber}</span> : null}

          <ConnectionBadge connection={connection} />
        </>
      }
      actions={
        <>
          {canClose ? <GameAction onSelect={confirmClose}>Close Room</GameAction> : null}

          {seated ? <GameAction onSelect={onRelease}>Leave seat</GameAction> : null}

          {seated ? <VibrateSetting /> : null}
        </>
      }
    >
      {canClose ? (
        <CloseRoomDialog open={closeOpen} onOpenChange={setCloseOpen} onCloseRoom={onCloseRoom} />
      ) : null}
    </RoyaltyHeader>
  );
}
