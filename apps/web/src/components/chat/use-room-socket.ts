import { useCallback, useEffect, useRef, useState } from "react";
import { useSelector } from "@tanstack/react-store";

import { useRoomSocket as useSharedRoomSocket } from "@projects/room-client/use-room-socket";
import type { RoomConnection } from "@projects/room-client/use-room-socket";
import type { KnownEvent } from "@projects/room-protocol/kinds";
import { SEND_RATE_LIMIT_COUNT, SEND_RATE_LIMIT_WINDOW_MS } from "@projects/room-protocol/limits";
import { serverRoomSocketOptions } from "@/components/rooms/room-endpoint";

import { createKeyedTimers } from "./keyed-timers";
import { isChatTyping } from "./room-events";
import type { MemberView, RoomTimelineEntry } from "./room-events";
import { applyEvent, createRoomStore, removeTypingUser } from "./room-store";
import type { MyRole, RoomState, SpectatorReason } from "./room-store";

// 3s window exceeds the server's 1.5s debounce so an actively-typing User
// keeps refreshing their own indicator instead of flickering off between
// pings.
const TYPING_EXPIRY_MS = 3000;

// Client-side mirror of the server's 1.5s typing debounce. Suppresses
// wasted intents during a flurry of input events; the server is still the
// authoritative debouncer.
const TYPING_PING_INTERVAL_MS = 1500;

// Rate-limit rejection is purely transient UI — surface a toast and leave
// the pending input alone so the User can edit and resend. Every other
// rejection is folded into the store (`auth_lost`) or has its own UI.
function rejectionCopy(reason: string): string | null {
  if (reason !== "rate_limit_send_message") {
    return null;
  }

  const seconds = SEND_RATE_LIMIT_WINDOW_MS / 1000;

  return `Slow down a bit — you can send ${SEND_RATE_LIMIT_COUNT} messages per ${seconds}s.`;
}

type UseChatRoomSocket = {
  status: RoomConnection;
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

// A chat Room on the Bun server: the shared Room socket, with every event
// folded into the chat store, and typing indicators that expire. The store
// is per mount: callers key the component by `slug`.
export function useRoomSocket(slug: string): UseChatRoomSocket {
  const [store] = useState(() => createRoomStore());

  const [typingTimers] = useState(() => createKeyedTimers());

  const lastPingAtRef = useRef<number>(0);

  // No typing timer outlives the Room.
  useEffect(() => () => typingTimers.clearAll(), [typingTimers]);

  const onEvent = useCallback(
    (event: KnownEvent): void => {
      applyEvent(store, event);

      // A fresh typing event from the same User restarts the 3s expiry —
      // an actively-typing User keeps refreshing without flicker.
      if (isChatTyping(event)) {
        const { userId } = event.payload;
        typingTimers.restart(userId, TYPING_EXPIRY_MS, () => removeTypingUser(store, userId));
      }
    },
    [store, typingTimers],
  );

  const room = useSharedRoomSocket({
    slug,
    socketOptionsFor: serverRoomSocketOptions,
    rejectionCopy,
    onEvent,
  });

  const { send: sendIntent } = room;

  const myUserId = useSelector(store, (s: RoomState) => s.myUserId);

  const myRole = useSelector(store, (s: RoomState) => s.myRole);

  const spectatorReason = useSelector(store, (s: RoomState) => s.spectatorReason);

  const sessionExpired = useSelector(store, (s: RoomState) => s.sessionExpired);

  const spectatorCount = useSelector(store, (s: RoomState) => s.spectatorCount);

  const members = useSelector(store, (s: RoomState) => s.members);

  const displayNamesByUserId = useSelector(store, (s: RoomState) => s.displayNamesByUserId);

  const timeline = useSelector(store, (s: RoomState) => s.timeline);

  const typingUserIds = useSelector(store, (s: RoomState) => s.typingUserIds);

  const send = useCallback(
    (text: string): void => sendIntent({ kind: "chat.send_message", payload: { text } }),
    [sendIntent],
  );

  const sendTypingPing = useCallback((): void => {
    const now = Date.now();

    if (now - lastPingAtRef.current < TYPING_PING_INTERVAL_MS) {
      return;
    }

    lastPingAtRef.current = now;

    sendIntent({ kind: "chat.typing_ping", payload: {} });
  }, [sendIntent]);

  return {
    status: room.connection,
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
