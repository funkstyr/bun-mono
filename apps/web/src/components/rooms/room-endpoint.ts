import { env } from "@projects/env/web";
import { guestRoomBackend, serverRoomBackend } from "@projects/game-shell/room-backend";
import type { RoomBackend } from "@projects/game-shell/room-backend";
import { roomSocketOptions, storedGuestSecret } from "@projects/room-client/room-endpoint";
import type { RoomSocketOptions } from "@projects/room-client/room-endpoint";
import { client } from "@/utils/orpc";

// Game Rooms are guest Rooms on the Cloudflare rooms-worker when
// `VITE_ROOM_HOST` is set (with its Lobby: Visibility, Open games, Quick
// match), otherwise signed-in Rooms on the Bun server.
export const usesGuestRooms: boolean = env.VITE_ROOM_HOST !== undefined;

export const roomBackend: RoomBackend =
  env.VITE_ROOM_HOST === undefined
    ? serverRoomBackend(env.VITE_SERVER_URL, async (kind) => {
        const { slug } = await client.room.create({ kind });

        return slug;
      })
    : guestRoomBackend(env.VITE_ROOM_HOST);

// Chat Rooms only live on the Bun server, whatever `VITE_ROOM_HOST` says.
export function serverRoomSocketOptions(slug: string): RoomSocketOptions {
  return roomSocketOptions(slug, {
    serverUrl: env.VITE_SERVER_URL,
    roomHost: undefined,
    guestSecret: storedGuestSecret,
  });
}
