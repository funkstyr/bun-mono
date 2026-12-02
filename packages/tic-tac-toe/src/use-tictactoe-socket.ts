import { useCallback, useEffect, useRef, useState } from "react";
import { PartySocket } from "partysocket";

import { toast } from "@projects/core-ui/toast";
import type { IntentEnvelope } from "@projects/room-protocol/envelope";
import { decodeEvent } from "@projects/room-protocol/kinds";
import type { StateSnapshotPayload } from "@projects/room-protocol/tictactoe";

import type { RoomSocketOptions } from "./room-endpoint";
import type { RoomConnection } from "./tic-tac-toe-room";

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
  const [connection, setConnection] = useState<RoomConnection>("connecting");

  const [snapshot, setSnapshot] = useState<StateSnapshotPayload | null>(null);

  const socketRef = useRef<PartySocket | null>(null);

  useEffect(() => {
    const socket = new PartySocket(socketOptionsFor(slug));

    socketRef.current = socket;

    const onOpen = (): void => setConnection("open");
    const onClose = (): void => setConnection("closed");

    const onMessage = (ev: MessageEvent): void => {
      const parsed = decodeEvent(String(ev.data));

      if (!parsed.ok) {
        return;
      }

      if (parsed.value.kind === "tictactoe.state_snapshot") {
        setSnapshot(parsed.value.payload);
      }

      if (parsed.value.kind === "room.intent_rejected") {
        const { reason } = parsed.value.payload;
        toast.error(rejectionCopy(reason));
      }
    };

    socket.addEventListener("open", onOpen);
    socket.addEventListener("close", onClose);
    socket.addEventListener("message", onMessage);

    return () => {
      socket.removeEventListener("open", onOpen);
      socket.removeEventListener("close", onClose);
      socket.removeEventListener("message", onMessage);
      socket.close();
      socketRef.current = null;
    };
  }, [slug, socketOptionsFor]);

  const send = useCallback((intent: Omit<IntentEnvelope, "intentId">) => {
    socketRef.current?.send(JSON.stringify({ ...intent, intentId: crypto.randomUUID() }));
  }, []);

  const move = useCallback(
    (cell: number) => send({ kind: "tictactoe.move", payload: { cell } }),
    [send],
  );

  const rematch = useCallback(() => send({ kind: "tictactoe.rematch", payload: {} }), [send]);

  return { connection, snapshot, move, rematch };
}
