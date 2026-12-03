import { useCallback } from "react";

import type { RoomSocketOptions } from "@projects/room-client/room-endpoint";
import { useRoomSocket } from "@projects/room-client/use-room-socket";
import type { RoomConnection } from "@projects/room-client/use-room-socket";
import type { StateSnapshotPayload } from "@projects/room-protocol/tictactoe";

export type UseTicTacToeSocket = {
  connection: RoomConnection;
  snapshot: StateSnapshotPayload | null;
  move: (cell: number) => void;
  rematch: () => void;
};

function rejectionCopy(reason: string): string {
  switch (reason) {
    case "not_your_turn":
      return "It isn't your turn yet.";
    case "not_a_player":
      return "Both sides are taken — you're watching this one.";
    case "spectator_cannot_act":
      return "Sign in to play.";
    case "unsupported_intent":
      return "That isn't supported here.";
    default:
      return `Move rejected (${reason}).`;
  }
}

// Plays a tic-tac-toe Room over the shared Room WebSocket. The server sends
// this viewer's board (`tictactoe.state_snapshot`) on connect and after every
// change, so the latest one is the whole view. Moves are fire-and-forget: the
// next snapshot is the acknowledgement, and a rejection comes back as a toast.
// `socketOptionsFor` picks the host (the app's env decides); pass a stable,
// module-level function so the socket only reopens when the slug changes.
export function useTicTacToeSocket(
  slug: string,
  socketOptionsFor: (slug: string) => RoomSocketOptions,
): UseTicTacToeSocket {
  const { connection, snapshot, send } = useRoomSocket({
    slug,
    socketOptionsFor,
    snapshotKind: "tictactoe.state_snapshot",
    rejectionCopy,
  });

  const move = useCallback(
    (cell: number) => send({ kind: "tictactoe.move", payload: { cell } }),
    [send],
  );

  const rematch = useCallback(() => send({ kind: "tictactoe.rematch", payload: {} }), [send]);

  return { connection, snapshot, move, rematch };
}
