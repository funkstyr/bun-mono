import { env } from "@projects/env/web";
import { roomSocketOptions, storedGuestSecret } from "@projects/tic-tac-toe/room-endpoint";
import type { RoomSocketOptions } from "@projects/tic-tac-toe/room-endpoint";

// The Cloudflare rooms-worker this build plays Rooms on. The static site has
// no server of its own, so without `VITE_ROOM_HOST` there is no multiplayer.
export const guestRoomHost: string | undefined = env.VITE_ROOM_HOST;

export function guestRoomSocketOptions(slug: string): RoomSocketOptions {
  if (guestRoomHost === undefined) {
    throw new Error("VITE_ROOM_HOST is not set for this build");
  }

  return roomSocketOptions(slug, {
    serverUrl: guestRoomHost,
    roomHost: guestRoomHost,
    guestSecret: storedGuestSecret,
  });
}
