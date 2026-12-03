import { type } from "arktype";

import { eventEnvelope } from "./envelope";

export const roomMember = type({
  userId: "string >= 1",
  // Slots run 0 to the Room kind's Member cap; Royalty's is the largest (12).
  slot: "0 <= number.integer < 12",
  displayName: "string",
  online: "boolean",
  lastSeenAt: "number.integer | null",
});

export type RoomMember = typeof roomMember.infer;

// Only emitted when `yourRole === "spectator"` was forced; absent on
// anonymous-spectator and full-room-spectator attaches.
export type SpectatorReason = "membership_cap";

export const roomSnapshotPayload = type({
  members: roomMember.array(),
  recentEvents: eventEnvelope.array().atMostLength(100),
  spectatorCount: "number.integer >= 0",
  yourRole: "'member' | 'spectator'",
  yourSlot: "(0 <= number.integer < 12) | null",
  yourUserId: "string | null",
  "reason?": "'membership_cap'",
});

export type RoomSnapshotPayload = typeof roomSnapshotPayload.infer;

export const intentRejectedPayload = type({
  intentId: "string >= 1",
  reason: "string >= 1",
});

export type IntentRejectedPayload = typeof intentRejectedPayload.infer;
