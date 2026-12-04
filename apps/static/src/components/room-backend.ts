import { env } from "@projects/env/web";
import { guestRoomBackend } from "@projects/game-shell/room-backend";
import type { RoomBackend } from "@projects/game-shell/room-backend";

// Guest Rooms on the Cloudflare rooms-worker this build plays on. The static
// site has no server of its own, so without `VITE_ROOM_HOST` there is no
// multiplayer: the Room pages say so and the solo pages hide their links.
export const roomBackend: RoomBackend | undefined =
  env.VITE_ROOM_HOST === undefined ? undefined : guestRoomBackend(env.VITE_ROOM_HOST);
