import { env } from "@projects/env/web";
import { roomSocketOptions, storedGuestSecret } from "@projects/tic-tac-toe/room-endpoint";
import type { RoomSocketOptions } from "@projects/tic-tac-toe/room-endpoint";

export const usesGuestRooms: boolean = env.VITE_ROOM_HOST !== undefined;

// This build's Room host: the Cloudflare rooms-worker as a guest when
// `VITE_ROOM_HOST` is set, otherwise the Bun server with a session.
export function currentRoomSocketOptions(slug: string): RoomSocketOptions {
  return roomSocketOptions(slug, {
    serverUrl: env.VITE_SERVER_URL,
    roomHost: env.VITE_ROOM_HOST,
    guestSecret: storedGuestSecret,
  });
}
