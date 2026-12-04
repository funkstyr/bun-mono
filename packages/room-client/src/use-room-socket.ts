import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { PartySocket } from "partysocket";

import { toast } from "@projects/core-ui/toast";
import type { IntentEnvelope } from "@projects/room-protocol/envelope";
import { decodeEvent } from "@projects/room-protocol/kinds";
import type { KnownEvent } from "@projects/room-protocol/kinds";

import type { RoomSocketOptions } from "./room-endpoint";

// `closed` is reconnecting after a drop; `unavailable` is still retrying,
// but tries have failed `UNAVAILABLE_AFTER` times in a row, so the host is
// down or refusing (e.g. over its daily limits) rather than a blip.
export type RoomConnection = "connecting" | "open" | "closed" | "unavailable";

// Failed tries in a row (no open between) before the Room is unavailable.
export const UNAVAILABLE_AFTER = 3;

// An intent as the caller writes it; `send` adds the intent id.
export type RoomIntent = Omit<IntentEnvelope, "intentId">;

type EventKind = KnownEvent["kind"];

type EventOf<K extends EventKind> = Extract<KnownEvent, { kind: K }>;

type PayloadByKind = { [E in KnownEvent as E["kind"]]: E["payload"] };

// The copy a rejection reason toasts with, or null to show nothing.
export type RejectionCopy = (reason: string) => string | null;

export type UseRoomSocketOptions<K extends EventKind = never> = {
  slug: string;
  // Picks the host (the app's env decides). Pass a stable, module-level
  // function so the socket only reopens when the slug changes.
  socketOptionsFor: (slug: string) => RoomSocketOptions;
  // The event whose latest payload is the whole view (a game's state
  // snapshot). Without one, `snapshot` stays null.
  snapshotKind?: K;
  rejectionCopy?: RejectionCopy;
  // Every decoded event, for callers that fold them into their own state.
  onEvent?: (event: KnownEvent) => void;
};

export type RoomSocket<K extends EventKind = never> = {
  connection: RoomConnection;
  snapshot: PayloadByKind[K] | null;
  send: (intent: RoomIntent) => void;
};

type View<K extends EventKind> = {
  slug: string;
  connection: RoomConnection;
  snapshot: PayloadByKind[K] | null;
};

function freshView<K extends EventKind>(slug: string): View<K> {
  return { slug, connection: "connecting", snapshot: null };
}

function isKind<K extends EventKind>(event: KnownEvent, kind: K | undefined): event is EventOf<K> {
  return event.kind === kind;
}

// A generic kind doesn't narrow the payload union, so this guard says what
// the kind check proves: the payload is that kind's.
function hasPayloadOf<K extends EventKind>(
  event: KnownEvent,
  kind: K | undefined,
): event is KnownEvent & { payload: PayloadByKind[K] } {
  return event.kind === kind;
}

// One Room over the shared Room WebSocket: PartySocket's lifecycle, decoded
// events, the latest snapshot of one kind, and rejections as toasts. Intents
// are fire-and-forget: the next snapshot is the acknowledgement. Moving to
// another slug closes the old socket and starts the view fresh.
export function useRoomSocket<K extends EventKind = never>(
  options: UseRoomSocketOptions<K>,
): RoomSocket<K> {
  const { slug, socketOptionsFor, snapshotKind } = options;

  const [view, setView] = useState<View<K>>(() => freshView(slug));

  const socketRef = useRef<PartySocket | null>(null);

  // Set once the Room is finished: closed, and its host has moved everyone
  // to the next Room.
  const roomFinishedRef = useRef(false);

  const handleEvent = useEffectEvent((event: KnownEvent) => {
    options.onEvent?.(event);

    if (hasPayloadOf(event, snapshotKind)) {
      const { payload } = event;
      setView((v) => ({ ...(v.slug === slug ? v : freshView(slug)), snapshot: payload }));
    }

    // The Room is finished: its host closed it and opened the next one. Its
    // last frames (each viewer's final view) are still coming, so the socket
    // stays until the Room closes it, and then isn't reopened. A Room that is
    // only closed still reconnects: its host may yet play again.
    if (isKind(event, "room.next")) {
      roomFinishedRef.current = true;
    }

    if (isKind(event, "room.intent_rejected")) {
      const copy = options.rejectionCopy?.(event.payload.reason) ?? null;

      if (copy !== null) {
        toast.error(copy);
      }
    }
  });

  useEffect(() => {
    const socket = new PartySocket(socketOptionsFor(slug));

    socketRef.current = socket;
    roomFinishedRef.current = false;

    const setConnection = (connection: RoomConnection): void =>
      setView((v) => ({ ...(v.slug === slug ? v : freshView(slug)), connection }));

    // Closes since the socket last opened.
    let failures = 0;

    const onOpen = (): void => {
      failures = 0;
      setConnection("open");
    };

    const onClose = (): void => {
      failures += 1;
      setConnection(failures >= UNAVAILABLE_AFTER ? "unavailable" : "closed");

      if (roomFinishedRef.current) {
        socket.close();
      }
    };

    const onMessage = (ev: MessageEvent): void => {
      // The server only sends text frames; a binary frame stringifies to
      // non-JSON and is dropped silently.
      const parsed = decodeEvent(String(ev.data));

      if (!parsed.ok) {
        if (parsed.error !== "invalid_json") {
          console.warn("decodeEvent failed:", parsed.error);
        }

        return;
      }

      handleEvent(parsed.value);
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

  const send = useCallback((intent: RoomIntent) => {
    socketRef.current?.send(JSON.stringify({ ...intent, intentId: crypto.randomUUID() }));
  }, []);

  const current = view.slug === slug ? view : freshView<K>(slug);

  return { connection: current.connection, snapshot: current.snapshot, send };
}
