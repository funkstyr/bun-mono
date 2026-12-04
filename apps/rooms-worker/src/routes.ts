// The slug part matches `roomSlug` in `@projects/room-protocol/room-intents`.
const ROOM_PATH = /^\/ws\/room\/([A-Za-z0-9]{4,32})$/;

// The Room slug in a `/ws/room/:slug` path, or null for any other path. The
// Worker routes on it and the RoomObject reads it back from the same request.
export function roomSlugOf(pathname: string): string | null {
  return ROOM_PATH.exec(pathname)?.[1] ?? null;
}

export const LOBBY_PATH = "/lobby";

// The one Room a Quick match should join, if any is waiting.
export const LOBBY_QUICK_PATH = "/lobby/quick";
