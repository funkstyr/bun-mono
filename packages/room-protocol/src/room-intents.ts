import { type } from "arktype";

export const leaveRoomPayload = type({});

export type LeaveRoomPayload = typeof leaveRoomPayload.infer;

// Durable: the Room was closed (a Royalty Room by its host). Nothing more is
// played. Connections stay, read-only, so they can follow the host to the
// next Room (`room.next`).
export const roomClosedPayload = type({});

export type RoomClosedPayload = typeof roomClosedPayload.infer;

// A Room's slug as the hosts route it (`/ws/room/:slug`, the rooms-worker's
// ROOM_PATH): never a URL or path.
export const roomSlug = type("/^[A-Za-z0-9]{4,32}$/");

// Durable: the host of a closed Room opened the next one (Play again). Every
// viewer can follow; hosts close every connection once it is broadcast.
export const roomNextPayload = type({ slug: roomSlug });

export type RoomNextPayload = typeof roomNextPayload.infer;
