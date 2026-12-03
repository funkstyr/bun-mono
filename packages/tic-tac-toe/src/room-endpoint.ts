export type RoomSocketOptions = {
  host: string;
  room: string;
  basePath: string;
  protocol: "ws" | "wss";
  query?: Record<string, string>;
};

export type RoomVisibility = "public" | "private";

export type RoomEndpointConfig = {
  serverUrl: string;
  roomHost: string | undefined;
  guestSecret: () => string;
  // Asked for when the Room is opened; the rooms-worker honours it only on
  // the handshake that founds the Room. Absent means private.
  visibility?: RoomVisibility;
  // The Room kind a guest founds the Room as (default tic-tac-toe). The Bun
  // server knows each Room's kind from its row, so this is guest-only.
  kind?: "tictactoe" | "royalty";
};

// Where a Room's socket goes. Both hosts serve `/ws/room/:slug`:
// the Bun server identifies a Member by session cookie, the Cloudflare
// rooms-worker by a guest secret the browser keeps.
export function roomSocketOptions(slug: string, config: RoomEndpointConfig): RoomSocketOptions {
  const url = new URL(config.roomHost ?? config.serverUrl);

  const options: RoomSocketOptions = {
    host: url.host,
    room: slug,
    basePath: `ws/room/${slug}`,
    protocol: url.protocol === "https:" ? "wss" : "ws",
  };

  if (config.roomHost === undefined) {
    return options;
  }

  const query = {
    kind: config.kind ?? "tictactoe",
    guest: config.guestSecret(),
    visibility: config.visibility ?? "private",
  };

  return { ...options, query };
}

const GUEST_SECRET_KEY = "projects.room-guest-secret";

// The browser's guest credential for the rooms-worker: made once, kept in
// localStorage, so a reload or reconnect reclaims the same seat.
export function storedGuestSecret(): string {
  const existing = localStorage.getItem(GUEST_SECRET_KEY);

  if (existing !== null) {
    return existing;
  }

  const fresh = crypto.randomUUID();
  // It only holds a guest's seat in a game, and must outlive reloads. Script
  // that could read it here could already play moves through this page, and
  // the rooms-worker is cross-origin, so an HttpOnly cookie isn't an option.
  // react-doctor-disable-next-line react-doctor/auth-token-in-web-storage
  localStorage.setItem(GUEST_SECRET_KEY, fresh);

  return fresh;
}

const SLUG_ALPHABET = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";

// Guest Rooms have no database row to create: the Durable Object for a slug
// comes into being on first connect, so the browser picks the slug.
export function newGuestRoomSlug(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(10));

  return Array.from(bytes, (b) => SLUG_ALPHABET[b % SLUG_ALPHABET.length]).join("");
}
