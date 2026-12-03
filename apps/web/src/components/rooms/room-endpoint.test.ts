import { describe, expect, it } from "vitest";

import { env } from "@projects/env/web";

import { roomBackend, serverRoomSocketOptions, usesGuestRooms } from "./room-endpoint";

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

describe("roomBackend", () => {
  it("plays guest Rooms with a Lobby on the rooms-worker, else Bun-server Rooms without one", () => {
    expect(usesGuestRooms).toBe(env.VITE_ROOM_HOST !== undefined);

    expect(roomBackend.lobby).toEqual(
      env.VITE_ROOM_HOST === undefined ? undefined : { roomHost: env.VITE_ROOM_HOST },
    );
  });

  it("founds a guest Room as its own kind, or joins a Bun-server Room with the session", () => {
    const royalty = roomBackend.socketOptionsFor("royalty")("abc");

    expect(royalty.basePath).toBe("ws/room/abc");
    expect(royalty.query?.["kind"]).toBe(env.VITE_ROOM_HOST === undefined ? undefined : "royalty");
  });
});
