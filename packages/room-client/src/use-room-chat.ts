import { useCallback, useEffect, useRef, useState } from "react";
import { useSelector } from "@tanstack/react-store";

import type { KnownEvent } from "@projects/room-protocol/kinds";
import { SEND_RATE_LIMIT_COUNT, SEND_RATE_LIMIT_WINDOW_MS } from "@projects/room-protocol/limits";

import { createKeyedTimers } from "./chat/keyed-timers";
import { isChatMessage, isChatTyping } from "./chat/room-events";
import type { MemberView, RoomTimelineEntry } from "./chat/room-events";
import { applyEvent, createRoomStore, removeTypingUser } from "./chat/room-store";
import type { MyRole, RoomState, SpectatorReason } from "./chat/room-store";
import { senderName } from "./chat/sender-name";
import type { RoomIntent } from "./use-room-socket";

export type { MemberView, MyRole, RoomTimelineEntry, SpectatorReason };

// 3s window exceeds the server's 1.5s debounce so an actively-typing User
// keeps refreshing their own indicator instead of flickering off between
// pings.
const TYPING_EXPIRY_MS = 3000;

// Client-side mirror of the server's 1.5s typing debounce. Suppresses
// wasted intents during a flurry of input events; the server is still the
// authoritative debouncer.
const TYPING_PING_INTERVAL_MS = 1500;

// What a guest without a Seat is told about chat in a guest Room (the
// rooms-worker lets only seated guests send it): the panel's note and the
// `seat_required` toast.
export const SEAT_REQUIRED_COPY = "Take a Seat to chat. Until then you can read along.";

// Chat's rejections are transient UI: a toast, leaving the pending input
// alone so the User can edit and resend. Null for every other reason, so a
// Room's own copy can take over.
export function chatRejectionCopy(reason: string): string | null {
  if (reason === "seat_required") {
    return SEAT_REQUIRED_COPY;
  }

  if (reason !== "rate_limit_send_message") {
    return null;
  }

  const seconds = SEND_RATE_LIMIT_WINDOW_MS / 1000;

  return `Slow down a bit — you can send ${SEND_RATE_LIMIT_COUNT} messages per ${seconds}s.`;
}

export type RoomChat = {
  myUserId: string | null;
  myRole: MyRole;
  spectatorReason: SpectatorReason | null;
  sessionExpired: boolean;
  spectatorCount: number;
  members: ReadonlyArray<MemberView>;
  displayNamesByUserId: Readonly<Record<string, string>>;
  timeline: ReadonlyArray<RoomTimelineEntry>;
  typingUserIds: ReadonlyArray<string>;
  // Fold every event from the Room's socket in here (`useRoomSocket`'s
  // `onEvent`); the chat reads only what it knows.
  onEvent: (event: KnownEvent) => void;
};

// A Room's chat as the browser sees it — Members, messages, who's typing —
// from the events of whatever socket the Room is on (a Chat Room's, or a
// Royalty Room's, shared with the Game). Typing indicators expire. The state
// is per mount: callers key the component by slug.
export function useRoomChat(): RoomChat {
  const [store] = useState(() => createRoomStore());

  const [typingTimers] = useState(() => createKeyedTimers());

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

  const state = useSelector(store, (s: RoomState) => s);

  return { ...state, onEvent };
}

// One chat message as a line of text: who sent it (by the name the Room knows them by) and
// whether it was this viewer.
export type ChatLine = { id: string; author: string; text: string; mine: boolean };

// The chat's messages, oldest first, without the joins and leaves around them.
export function chatLines(
  chat: Pick<RoomChat, "timeline" | "displayNamesByUserId" | "myUserId">,
): ReadonlyArray<ChatLine> {
  return chat.timeline.filter(isChatMessage).map((entry) => ({
    id: entry.id,
    author: entry.from === null ? "system" : senderName(entry.from, chat.displayNamesByUserId),
    text: entry.payload.text,
    mine: entry.from !== null && entry.from === chat.myUserId,
  }));
}

export type ChatActions = {
  sendMessage: (text: string) => void;
  sendTypingPing: () => void;
};

// The chat intents, over the Room socket's `send`.
export function useChatActions(send: (intent: RoomIntent) => void): ChatActions {
  const lastPingAtRef = useRef<number>(0);

  const sendMessage = useCallback(
    (text: string): void => send({ kind: "chat.send_message", payload: { text } }),
    [send],
  );

  const sendTypingPing = useCallback((): void => {
    const now = Date.now();

    if (now - lastPingAtRef.current < TYPING_PING_INTERVAL_MS) {
      return;
    }

    lastPingAtRef.current = now;

    send({ kind: "chat.typing_ping", payload: {} });
  }, [send]);

  return { sendMessage, sendTypingPing };
}
