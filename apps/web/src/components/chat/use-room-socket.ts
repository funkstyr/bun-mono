import { useCallback, useEffect, useRef, useState } from "react";
import { useSelector } from "@tanstack/react-store";
import { PartySocket } from "partysocket";

import { toast } from "@bun-mono/core-ui/toast";
import { env } from "@bun-mono/env/web";
import type { IntentEnvelope } from "@bun-mono/room-protocol/envelope";
import { decodeEvent } from "@bun-mono/room-protocol/kinds";
import { SEND_RATE_LIMIT_COUNT, SEND_RATE_LIMIT_WINDOW_MS } from "@bun-mono/room-protocol/limits";

import { createKeyedTimers } from "./keyed-timers";
import { isChatTyping, isIntentRejected } from "./room-events";
import type { MemberView, RoomTimelineEntry } from "./room-events";
import { applyEvent, createRoomStore, removeTypingUser, resetStore, setStatus } from "./room-store";
import type { ConnectionStatus, MyRole, RoomState, SpectatorReason } from "./room-store";

export type { ConnectionStatus, MyRole, SpectatorReason };

// 3s window exceeds the server's 1.5s debounce so an actively-typing User
// keeps refreshing their own indicator instead of flickering off between
// pings.
const TYPING_EXPIRY_MS = 3000;

// Client-side mirror of the server's 1.5s typing debounce. Suppresses
// wasted intents during a flurry of input events; the server is still the
// authoritative debouncer.
const TYPING_PING_INTERVAL_MS = 1500;

type UseRoomSocket = {
  status: ConnectionStatus;
  myUserId: string | null;
  myRole: MyRole;
  spectatorReason: SpectatorReason | null;
  sessionExpired: boolean;
  spectatorCount: number;
  members: ReadonlyArray<MemberView>;
  displayNamesByUserId: Readonly<Record<string, string>>;
  timeline: ReadonlyArray<RoomTimelineEntry>;
  typingUserIds: ReadonlyArray<string>;
  send: (text: string) => void;
  sendTypingPing: () => void;
};

export function useRoomSocket(slug: string): UseRoomSocket {
  const [store] = useState(() => createRoomStore());

  const socketRef = useRef<PartySocket | null>(null);
  const lastPingAtRef = useRef<number>(0);

  useEffect(() => {
    resetStore(store);
    // The ref persists across slug changes; clear it so a quick room-switch
    // doesn't suppress the first ping against the previous room's timestamp.
    lastPingAtRef.current = 0;

    const url = new URL(env.VITE_SERVER_URL);

    const socket = new PartySocket({
      host: url.host,
      room: slug,
      basePath: `ws/room/${slug}`,
      protocol: url.protocol === "https:" ? "wss" : "ws",
    });

    socketRef.current = socket;

    const typingTimers = createKeyedTimers();

    const onOpen = (): void => setStatus(store, "open");
    const onClose = (): void => setStatus(store, "closed");

    const onMessage = (ev: MessageEvent): void => {
      // The server only sends text frames; a binary frame stringifies to
      // non-JSON and is dropped silently, as before.
      const parsed = decodeEvent(String(ev.data));

      if (!parsed.ok) {
        if (parsed.error !== "invalid_json") {
          console.warn("decodeEvent failed:", parsed.error);
        }

        return;
      }

      applyEvent(store, parsed.value);

      // Rate-limit rejection is purely transient UI — surface a toast and
      // leave the pending input alone so the User can edit and resend.
      if (
        isIntentRejected(parsed.value) &&
        parsed.value.payload.reason === "rate_limit_send_message"
      ) {
        const seconds = SEND_RATE_LIMIT_WINDOW_MS / 1000;
        toast.error(
          `Slow down a bit — you can send ${SEND_RATE_LIMIT_COUNT} messages per ${seconds}s.`,
        );
      }

      // A fresh typing event from the same User restarts the 3s expiry —
      // an actively-typing User keeps refreshing without flicker.
      if (isChatTyping(parsed.value)) {
        const { userId } = parsed.value.payload;
        typingTimers.restart(userId, TYPING_EXPIRY_MS, () => removeTypingUser(store, userId));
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

      typingTimers.clearAll();
      socketRef.current = null;
    };
  }, [slug, store]);

  const status = useSelector(store, (s: RoomState) => s.status);

  const myUserId = useSelector(store, (s: RoomState) => s.myUserId);

  const myRole = useSelector(store, (s: RoomState) => s.myRole);

  const spectatorReason = useSelector(store, (s: RoomState) => s.spectatorReason);

  const sessionExpired = useSelector(store, (s: RoomState) => s.sessionExpired);

  const spectatorCount = useSelector(store, (s: RoomState) => s.spectatorCount);

  const members = useSelector(store, (s: RoomState) => s.members);

  const displayNamesByUserId = useSelector(store, (s: RoomState) => s.displayNamesByUserId);

  const timeline = useSelector(store, (s: RoomState) => s.timeline);

  const typingUserIds = useSelector(store, (s: RoomState) => s.typingUserIds);

  const send = useCallback((text: string): void => {
    const sock = socketRef.current;

    if (!sock) {
      return;
    }

    const intent: IntentEnvelope = {
      kind: "chat.send_message",
      payload: { text },
      intentId: crypto.randomUUID(),
    };

    sock.send(JSON.stringify(intent));
  }, []);

  const sendTypingPing = useCallback((): void => {
    const sock = socketRef.current;

    if (!sock) {
      return;
    }

    const now = Date.now();

    if (now - lastPingAtRef.current < TYPING_PING_INTERVAL_MS) {
      return;
    }

    lastPingAtRef.current = now;

    const intent: IntentEnvelope = {
      kind: "chat.typing_ping",
      payload: {},
      intentId: crypto.randomUUID(),
    };

    sock.send(JSON.stringify(intent));
  }, []);

  return {
    status,
    myUserId,
    myRole,
    spectatorReason,
    sessionExpired,
    spectatorCount,
    members,
    displayNamesByUserId,
    timeline,
    typingUserIds,
    send,
    sendTypingPing,
  };
}
