import { env } from "@projects/env/web";

type SocketOptions = {
  host: string;
  room: string;
  basePath: string;
  protocol: "ws" | "wss";
  query?: Record<string, string>;
};

type EndpointConfig = {
  serverUrl: string;
  roomHost: string | undefined;
  guestSecret: () => string;
};

// Where a tic-tac-toe Room's socket goes. Both hosts serve `/ws/room/:slug`:
// the Bun server identifies a Member by session cookie, the Cloudflare
// rooms-worker by a guest secret the browser keeps.
export function roomSocketOptions(slug: string, config: EndpointConfig): SocketOptions {
  const url = new URL(config.roomHost ?? config.serverUrl);

  const options: SocketOptions = {
    host: url.host,
    room: slug,
    basePath: `ws/room/${slug}`,
    protocol: url.protocol === "https:" ? "wss" : "ws",
  };

  if (config.roomHost === undefined) {
    return options;
  }

  return { ...options, query: { kind: "tictactoe", guest: config.guestSecret() } };
}

const GUEST_SECRET_KEY = "projects.room-guest-secret";

// The browser's guest credential for the rooms-worker: made once, kept in
// localStorage, so a reload or reconnect reclaims the same seat.
function storedGuestSecret(): string {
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

export const usesGuestRooms: boolean = env.VITE_ROOM_HOST !== undefined;

export function currentRoomSocketOptions(slug: string): SocketOptions {
  return roomSocketOptions(slug, {
    serverUrl: env.VITE_SERVER_URL,
    roomHost: env.VITE_ROOM_HOST,
    guestSecret: storedGuestSecret,
  });
}

const SLUG_ALPHABET = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";

// Guest Rooms have no database row to create: the Durable Object for a slug
// comes into being on first connect, so the browser picks the slug.
export function newGuestRoomSlug(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(10));

  return Array.from(bytes, (b) => SLUG_ALPHABET[b % SLUG_ALPHABET.length]).join("");
}
