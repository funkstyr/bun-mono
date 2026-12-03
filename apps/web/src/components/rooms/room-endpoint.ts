import { env } from "@projects/env/web";
import { roomSocketOptions, storedGuestSecret } from "@projects/room-client/room-endpoint";
import type { RoomSocketOptions } from "@projects/room-client/room-endpoint";

export const usesGuestRooms: boolean = env.VITE_ROOM_HOST !== undefined;

function currentOptions(slug: string, kind: "tictactoe" | "royalty"): RoomSocketOptions {
  return roomSocketOptions(slug, {
    serverUrl: env.VITE_SERVER_URL,
    roomHost: env.VITE_ROOM_HOST,
    guestSecret: storedGuestSecret,
    kind,
  });
}

// This build's Room host: the Cloudflare rooms-worker as a guest when
// `VITE_ROOM_HOST` is set, otherwise the Bun server with a session. One
// module-level function per kind, so socket hooks see a stable reference.
export function currentRoomSocketOptions(slug: string): RoomSocketOptions {
  return currentOptions(slug, "tictactoe");
}

export function currentRoyaltySocketOptions(slug: string): RoomSocketOptions {
  return currentOptions(slug, "royalty");
}

// Chat Rooms only live on the Bun server, whatever `VITE_ROOM_HOST` says.
export function serverRoomSocketOptions(slug: string): RoomSocketOptions {
  return roomSocketOptions(slug, {
    serverUrl: env.VITE_SERVER_URL,
    roomHost: undefined,
    guestSecret: storedGuestSecret,
  });
}
