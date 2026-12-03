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
  });
});
