import { useCallback, useEffect, useRef, useState } from "react";
import { PartySocket } from "partysocket";

import { toast } from "@projects/core-ui/toast";
import type { IntentEnvelope } from "@projects/room-protocol/envelope";
import { decodeEvent } from "@projects/room-protocol/kinds";
import type { StateSnapshotPayload } from "@projects/room-protocol/royalty";

import type { Card } from "./engine";
import type { RoomConnection } from "./royalty-room";

// Where the Room's socket goes. The app decides (Bun server or the
// Cloudflare rooms-worker), so the package doesn't read env.
export type RoyaltySocketOptions = ConstructorParameters<typeof PartySocket>[0];

export type RoyaltyActions = {
  claim: () => void;
  release: () => void;
  start: () => void;
  play: (cards: ReadonlyArray<Card>) => void;
  pass: () => void;
};

export type UseRoyaltySocket = RoyaltyActions & {
  connection: RoomConnection;
  table: StateSnapshotPayload | null;
};

const REJECTION_COPY = new Map([
  ["not_your_turn", "It isn't your turn yet."],
  ["not_seated", "Take a seat to play."],
  ["illegal_hand", "Those cards don't make a Hand."],
  ["illegal_move", "That Hand doesn't beat the one on the table."],
  ["cannot_pass_lead", "You're leading: play any Hand."],
  ["room_full", "Every Seat is taken."],
  ["already_seated", "You already have a Seat."],
  ["already_queued", "You're already in the queue."],
  ["queue_full", "The queue is full. You can keep watching."],
  ["already_started", "This Room has already started."],
  ["spectator_cannot_act", "Spectators can't play here."],
  ["no_game_in_progress", "No Game is being played right now."],
]);

export function rejectionCopy(reason: string): string {
  return REJECTION_COPY.get(reason) ?? `Move rejected (${reason}).`;
}

// Plays a Royalty Room over the shared Room WebSocket. The server sends this
// viewer's Table (`royalty.state_snapshot`) on connect and after every
// change, so the latest one is the whole view. Actions are fire-and-forget:
// the next Table is the acknowledgement, and a rejection comes back as a
// toast. Pass a stable, module-level `socketOptionsFor` so the socket only
// reopens when the slug changes; callers key the component by `slug`.
export function useRoyaltySocket(
  slug: string,
  socketOptionsFor: (slug: string) => RoyaltySocketOptions,
): UseRoyaltySocket {
  const [connection, setConnection] = useState<RoomConnection>("connecting");
  const [table, setTable] = useState<StateSnapshotPayload | null>(null);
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

      if (parsed.value.kind === "royalty.state_snapshot") {
        setTable(parsed.value.payload);
      }

      if (parsed.value.kind === "room.intent_rejected") {
        toast.error(rejectionCopy(parsed.value.payload.reason));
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

  const claim = useCallback(() => send({ kind: "royalty.claim_seat", payload: {} }), [send]);
  const release = useCallback(() => send({ kind: "royalty.release_seat", payload: {} }), [send]);
  const start = useCallback(() => send({ kind: "royalty.start", payload: {} }), [send]);
  const pass = useCallback(() => send({ kind: "royalty.pass", payload: {} }), [send]);

  const play = useCallback(
    (cards: ReadonlyArray<Card>) => send({ kind: "royalty.play_hand", payload: { cards } }),
    [send],
  );

  return { connection, table, claim, release, start, play, pass };
}
