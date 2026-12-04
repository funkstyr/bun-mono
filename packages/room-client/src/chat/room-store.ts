import { Store } from "@tanstack/store";

import type { EventEnvelope } from "@projects/room-protocol/envelope";
import type { SpectatorReason } from "@projects/room-protocol/system";

import {
  isChatMessage,
  isChatTyping,
  isIntentRejected,
  isMemberJoined,
  isMemberLeft,
  isMemberOffline,
  isMemberOnline,
  isMemberRenamed,
  isRoomSnapshot,
  isTimelineEntry,
} from "./room-events";
import type { MemberView, RoomTimelineEntry } from "./room-events";

export type { SpectatorReason };

export type MyRole = "unknown" | "member" | "spectator";

export type RoomState = {
  myUserId: string | null;
  myRole: MyRole;
  spectatorReason: SpectatorReason | null;
  spectatorCount: number;
  members: ReadonlyArray<MemberView>;
  // Persists across `member_left` so the message list can still render the User's name after they leave.
  displayNamesByUserId: Readonly<Record<string, string>>;
  timeline: ReadonlyArray<RoomTimelineEntry>;
  typingUserIds: ReadonlyArray<string>;
  // Set by an `auth_lost` rejection — the server demoted this connection
  // because the handshake cookie was revoked/expired. Drives a sticky
  // "session expired" banner with a sign-in link.
  sessionExpired: boolean;
};

const initial: RoomState = {
  myUserId: null,
  myRole: "unknown",
  spectatorReason: null,
  spectatorCount: 0,
  members: [],
  displayNamesByUserId: {},
  timeline: [],
  typingUserIds: [],
  sessionExpired: false,
};

export type RoomStore = Store<RoomState>;

export function createRoomStore(): RoomStore {
  return new Store<RoomState>(initial);
}

export function applyEvent(store: RoomStore, event: EventEnvelope): void {
  if (isRoomSnapshot(event)) {
    const { payload } = event;
    const timeline = payload.recentEvents.filter(isTimelineEntry);
    store.setState(() => ({
      myUserId: payload.yourUserId,
      myRole: payload.yourRole,
      spectatorReason: payload.reason ?? null,
      spectatorCount: payload.spectatorCount,
      members: sortBySlot(payload.members),
      displayNamesByUserId: collectDisplayNames(payload.members, timeline),
      timeline,
      // Snapshot doesn't carry typing state — typing is transient by definition.
      typingUserIds: [],
      sessionExpired: false,
    }));

    return;
  }

  if (isIntentRejected(event)) {
    const { reason } = event.payload;

    if (reason === "auth_lost") {
      // Server demoted us in place: we keep reading messages but can't send.
      // Flip local role/identity to match so the input swap (Member → Spectator
      // footer) renders without waiting for a fresh snapshot.
      store.setState((s) => ({
        ...s,
        myRole: "spectator",
        myUserId: null,
        sessionExpired: true,
      }));
    }

    // `rate_limit_send_message` is handled imperatively (toast) in the
    // socket consumer; nothing to fold into the store. Any other rejection
    // kind already has dedicated handling (membership_cap snapshot, etc.).
    return;
  }

  if (isChatMessage(event)) {
    // A guest Room replays its chat to every socket that attaches, so a
    // reconnect hears messages it already has.
    store.setState((s) =>
      s.timeline.some((entry) => entry.id === event.id)
        ? s
        : { ...s, timeline: [...s.timeline, event] },
    );

    return;
  }

  if (isMemberJoined(event)) {
    const { userId, slot, displayName } = event.payload;
    store.setState((s) => {
      // Promotion-on-intent: when *I* am the user being joined, this event
      // arrives before any reply to my pending chat intent — flip my role
      // so the input unlocks immediately without a snapshot round-trip.
      const isMe = userId === s.myUserId;
      const myRole: MyRole = isMe ? "member" : s.myRole;
      const spectatorReason: SpectatorReason | null = isMe ? null : s.spectatorReason;

      return {
        ...s,
        myRole,
        spectatorReason,
        members: sortBySlot([
          ...s.members.filter((m) => m.userId !== userId),
          { userId, slot, displayName, online: false, lastSeenAt: null },
        ]),
        displayNamesByUserId: { ...s.displayNamesByUserId, [userId]: displayName },
        timeline: [...s.timeline, event],
      };
    });

    return;
  }

  if (isMemberLeft(event)) {
    const { userId } = event.payload;
    store.setState((s) => ({
      ...s,
      members: s.members.filter((m) => m.userId !== userId),
      timeline: [...s.timeline, event],
    }));

    return;
  }

  if (isMemberOnline(event)) {
    const { userId, displayName } = event.payload;

    if (displayName === undefined) {
      patchMember(store, userId, { online: true, lastSeenAt: null });

      return;
    }

    // A name on member_online is the Member's current one: a rename made
    // while they were away reaches the roster and their earlier messages.
    patchMember(store, userId, { online: true, lastSeenAt: null, displayName });
    store.setState((s) => ({
      ...s,
      displayNamesByUserId: { ...s.displayNamesByUserId, [userId]: displayName },
    }));

    return;
  }

  // A connected Member renamed themselves: the roster and their messages
  // take the new name; presence is untouched.
  if (isMemberRenamed(event)) {
    const { userId, displayName } = event.payload;

    patchMember(store, userId, { displayName });
    store.setState((s) => ({
      ...s,
      displayNamesByUserId: { ...s.displayNamesByUserId, [userId]: displayName },
    }));

    return;
  }

  if (isMemberOffline(event)) {
    patchMember(store, event.payload.userId, { online: false, lastSeenAt: event.ts });

    return;
  }

  if (isChatTyping(event)) {
    const { userId } = event.payload;
    store.setState((s) => {
      if (s.typingUserIds.includes(userId)) {
        return s;
      }

      return { ...s, typingUserIds: [...s.typingUserIds, userId] };
    });

    return;
  }
}

export function removeTypingUser(store: RoomStore, userId: string): void {
  store.setState((s) => {
    if (!s.typingUserIds.includes(userId)) {
      return s;
    }

    return { ...s, typingUserIds: s.typingUserIds.filter((id) => id !== userId) };
  });
}

function patchMember(store: RoomStore, userId: string, patch: Partial<MemberView>): void {
  store.setState((s) => ({
    ...s,
    members: s.members.map((m) => (m.userId === userId ? { ...m, ...patch } : m)),
  }));
}

function sortBySlot(members: ReadonlyArray<MemberView>): Array<MemberView> {
  return [...members].toSorted((a, b) => a.slot - b.slot);
}

// Includes historical member_joined events so a User who left before the
// snapshot but is still in the recent-events window keeps their name. The
// roster goes last: it carries a Member's current name, which wins over the
// one they joined with.
function collectDisplayNames(
  members: ReadonlyArray<MemberView>,
  timeline: ReadonlyArray<RoomTimelineEntry>,
) {
  const out: Record<string, string> = {};

  for (const entry of timeline) {
    if (isMemberJoined(entry)) {
      out[entry.payload.userId] = entry.payload.displayName;
    }
  }

  for (const m of members) {
    out[m.userId] = m.displayName;
  }

  return out;
}
