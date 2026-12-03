import type { RoomKind } from "./room-backend";

// Both apps mount the games at the same paths; the shell's pages link and
// navigate by these.
export const ROOM_ROUTE: Readonly<Record<RoomKind, string>> = {
  tictactoe: "/tic-tac-toe/m/$slug",
  royalty: "/royalty/m/$slug",
};

export const OPEN_ROOM_ROUTE: Readonly<Record<RoomKind, string>> = {
  tictactoe: "/tic-tac-toe/m",
  royalty: "/royalty/m",
};
