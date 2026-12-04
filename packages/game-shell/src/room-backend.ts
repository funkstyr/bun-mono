import {
  newGuestRoomSlug,
  roomSocketOptions,
  storedGuestSecret,
} from "@projects/room-client/room-endpoint";
import type { RoomSocketOptions, RoomVisibility } from "@projects/room-client/room-endpoint";
import type { LobbyKind } from "@projects/room-client/use-open-games";
import { GUEST_ROOM_CHAT } from "@projects/room-protocol/features";

// The game Rooms the shell hosts. Chat Rooms are the web app's own.
export type RoomKind = LobbyKind;

export type SocketOptionsFor = (slug: string) => RoomSocketOptions;

// The directory of public Rooms waiting for a player (UI copy: "Open
// games"), read from the rooms-worker. Quick match reads it too.
export type RoomLobby = { roomHost: string };

// Who may send chat in a game Room that carries it: every Member (the Bun
// server), or only guests holding a Seat (the rooms-worker); the rest read.
export type ChatSenders = "members" | "seated";

// Where an app's game Rooms live. The pages only open Rooms, connect to
// them, and (when there is a Lobby) list and match public ones.
export type RoomBackend = {
  // Opens a fresh Room of `kind` and resolves its slug.
  openRoom: (kind: RoomKind) => Promise<string>;
  // The same function for the same arguments every call, so a Room's
  // socket only reopens when its slug changes. Visibility only reaches a
  // backend with a Lobby, on the handshake that founds the Room.
  socketOptionsFor: (kind: RoomKind, visibility?: RoomVisibility) => SocketOptionsFor;
  // Absent when the backend has no Lobby: no Visibility, Open games or
  // Quick match.
  lobby?: RoomLobby;
  // Whether a game Room also carries chat, and who may send it. Absent
  // when it has none.
  chat?: ChatSenders;
};

// Guest Rooms on the Cloudflare rooms-worker: there is no row to create, so
// opening one is picking a fresh slug, and the browser's guest secret holds
// its Seat.
export function guestRoomBackend(roomHost: string): RoomBackend {
  const optionsFor = (kind: RoomKind, visibility: RoomVisibility): SocketOptionsFor => {
    const config = {
      serverUrl: roomHost,
      roomHost,
      guestSecret: storedGuestSecret,
      kind,
      visibility,
    };

    return (slug) => roomSocketOptions(slug, config);
  };

  const options = {
    tictactoe: {
      private: optionsFor("tictactoe", "private"),
      public: optionsFor("tictactoe", "public"),
    },
    royalty: { private: optionsFor("royalty", "private"), public: optionsFor("royalty", "public") },
  };

  return {
    openRoom: async () => newGuestRoomSlug(),
    socketOptionsFor: (kind, visibility = "private") => options[kind][visibility],
    lobby: { roomHost },
    // Seated guests chat only while `GUEST_ROOM_CHAT` is on.
    ...(GUEST_ROOM_CHAT && { chat: "seated" as const }),
  };
}

// Signed-in Rooms on the Bun server: opening one creates its row (which
// needs a session), and the session cookie identifies the Member. The
// server knows each Room's kind from its row, so one socketOptionsFor
// serves every kind. No Lobby yet; a Royalty Room there has chat.
export function serverRoomBackend(
  serverUrl: string,
  createRoom: (kind: RoomKind) => Promise<string>,
): RoomBackend {
  const config = { serverUrl, roomHost: undefined, guestSecret: storedGuestSecret };

  const socketOptionsFor: SocketOptionsFor = (slug) => roomSocketOptions(slug, config);

  return {
    openRoom: createRoom,
    socketOptionsFor: () => socketOptionsFor,
    chat: "members",
  };
}
