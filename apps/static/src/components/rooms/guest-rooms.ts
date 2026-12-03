import { env } from "@projects/env/web";
import { roomSocketOptions, storedGuestSecret } from "@projects/tic-tac-toe/room-endpoint";
import type { RoomSocketOptions, RoomVisibility } from "@projects/tic-tac-toe/room-endpoint";

// The Cloudflare rooms-worker this build plays Rooms on. The static site has
// no server of its own, so without `VITE_ROOM_HOST` there is no multiplayer.
export const guestRoomHost: string | undefined = env.VITE_ROOM_HOST;

function socketOptions(
  slug: string,
  kind: "tictactoe" | "royalty",
  visibility: RoomVisibility,
): RoomSocketOptions {
  if (guestRoomHost === undefined) {
    throw new Error("VITE_ROOM_HOST is not set for this build");
  }

  return roomSocketOptions(slug, {
    serverUrl: guestRoomHost,
    roomHost: guestRoomHost,
    guestSecret: storedGuestSecret,
    kind,
    visibility,
  });
}

// Module-level, so the Room socket only reopens when the slug changes.
export function guestRoomSocketOptions(slug: string): RoomSocketOptions {
  return socketOptions(slug, "tictactoe", "private");
}

// For the guest opening a public Room: the founding handshake asks the
// rooms-worker to list it in the Lobby. Later handshakes can't change that.
export function publicGuestRoomSocketOptions(slug: string): RoomSocketOptions {
  return socketOptions(slug, "tictactoe", "public");
}

export function guestRoyaltySocketOptions(slug: string): RoomSocketOptions {
  return socketOptions(slug, "royalty", "private");
}

// For the guest opening a public Royalty Room: listed in Open games while
// anyone can still sit or queue.
export function publicGuestRoyaltySocketOptions(slug: string): RoomSocketOptions {
  return socketOptions(slug, "royalty", "public");
}
