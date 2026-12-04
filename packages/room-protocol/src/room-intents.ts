import { type } from "arktype";

export const leaveRoomPayload = type({});

export type LeaveRoomPayload = typeof leaveRoomPayload.infer;

// Durable: the Room was closed (a Royalty Room by its host). Nothing more is
// played; hosts close every connection once it is broadcast.
export const roomClosedPayload = type({});

export type RoomClosedPayload = typeof roomClosedPayload.infer;
