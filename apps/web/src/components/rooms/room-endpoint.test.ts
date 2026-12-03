<<<<<<< HEAD
import { describe, expect, it } from "vitest";

import { env } from "@projects/env/web";

import {
  currentRoomSocketOptions,
  currentRoyaltySocketOptions,
  serverRoomSocketOptions,
} from "./room-endpoint";

describe("serverRoomSocketOptions", () => {
  it("always targets the Bun server's Room path, with no guest query", () => {
    const options = serverRoomSocketOptions("chat1");

    expect(options).toEqual({
      host: new URL(env.VITE_SERVER_URL).host,
      room: "chat1",
      basePath: "ws/room/chat1",
      protocol: env.VITE_SERVER_URL.startsWith("https:") ? "wss" : "ws",
    });
  });
});

describe("current Room socket options", () => {
  it("founds a guest Room as its own kind when this build uses the rooms-worker", () => {
    const ticTacToe = currentRoomSocketOptions("abc");
    const royalty = currentRoyaltySocketOptions("abc");

    expect(ticTacToe.basePath).toBe("ws/room/abc");
    expect(ticTacToe.query?.["kind"]).toBe(
      env.VITE_ROOM_HOST === undefined ? undefined : "tictactoe",
    );
    expect(royalty.query?.["kind"]).toBe(env.VITE_ROOM_HOST === undefined ? undefined : "royalty");
=======
import { expect, it } from "vitest";

import { roomBackend, serverRoomSocketOptions, usesGuestRooms } from "./room-endpoint";

// The test build sets no `VITE_ROOM_HOST`, so game Rooms are signed-in Rooms
// on the Bun server.
it("plays game Rooms on the Bun server without VITE_ROOM_HOST", () => {
  expect(usesGuestRooms).toBe(false);
  expect(roomBackend.socketOptionsFor("royalty")("roy-1")).toEqual(
    serverRoomSocketOptions("roy-1"),
  );
});

it("has no Lobby on the Bun server, so the Room pages hide Open games", () => {
  expect(roomBackend.lobby).toBeUndefined();
});

it("connects chat Rooms to the Bun server with the session", () => {
  expect(serverRoomSocketOptions("chat-1")).toEqual({
    host: "localhost:3000",
    room: "chat-1",
    basePath: "ws/room/chat-1",
    protocol: "ws",
>>>>>>> 95aaa88 (feat(game-shell): shared game pages, app shell and RoomBackend for web and static)
  });
});
