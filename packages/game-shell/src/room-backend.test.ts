import { describe, expect, it, vi } from "vitest";

import { GUEST_ROOM_CHAT } from "@projects/room-protocol/features";

import { guestRoomBackend, serverRoomBackend } from "./room-backend";
import type { RoomKind } from "./room-backend";

describe("guestRoomBackend", () => {
  const backend = guestRoomBackend("https://rooms.example.com");

  it("founds a Room on the rooms-worker as a guest of the asked kind and Visibility", () => {
    const options = backend.socketOptionsFor("royalty", "public")("abc123");

    expect(options).toMatchObject({
      host: "rooms.example.com",
      protocol: "wss",
      basePath: "ws/room/abc123",
      query: { kind: "royalty", visibility: "public" },
    });

    expect(options.query?.["guest"]).toEqual(expect.any(String));
  });

  it("asks for a private Room when no Visibility is given", () => {
    const options = backend.socketOptionsFor("tictactoe")("abc123");

    expect(options.query).toMatchObject({ kind: "tictactoe", visibility: "private" });
  });

  it("hands out the same socketOptionsFor each time, so the socket doesn't reopen", () => {
    expect(backend.socketOptionsFor("royalty", "public")).toBe(
      backend.socketOptionsFor("royalty", "public"),
    );

    expect(backend.socketOptionsFor("tictactoe")).toBe(
      backend.socketOptionsFor("tictactoe", "private"),
    );
  });

  it("opens a Room by picking a fresh slug", async () => {
    const first = await backend.openRoom("tictactoe");
    const second = await backend.openRoom("tictactoe");

    expect(first).toMatch(/^[A-Za-z0-9]{10}$/);
    expect(second).not.toBe(first);
  });

  it("reads its Lobby from the rooms-worker", () => {
    expect(backend.lobby).toEqual({ roomHost: "https://rooms.example.com" });
  });

  it.runIf(GUEST_ROOM_CHAT)("carries chat only seated guests may send", () => {
    expect(backend.chat).toBe("seated");
  });

  it.runIf(!GUEST_ROOM_CHAT)("carries no chat while guest chat is off", () => {
    expect(backend.chat).toBeUndefined();
  });
});

describe("serverRoomBackend", () => {
  it("opens a Room by creating its row on the Bun server", async () => {
    const createRoom = vi.fn<(kind: RoomKind) => Promise<string>>(async () => "srv-slug");

    const backend = serverRoomBackend("http://localhost:3000", createRoom);

    await expect(backend.openRoom("royalty")).resolves.toBe("srv-slug");
    expect(createRoom).toHaveBeenCalledWith("royalty");
  });

  it("connects to the Bun server with the session, not a guest secret", () => {
    const backend = serverRoomBackend("http://localhost:3000", async () => "x");

    const options = backend.socketOptionsFor("royalty")("abc123");

    expect(options).toEqual({
      host: "localhost:3000",
      room: "abc123",
      basePath: "ws/room/abc123",
      protocol: "ws",
    });
  });

  it("has no Lobby, so Open games and Quick match stay hidden", () => {
    const backend = serverRoomBackend("http://localhost:3000", async () => "x");

    expect(backend.lobby).toBeUndefined();
  });

  it("carries chat its Members send in its game Rooms", () => {
    expect(serverRoomBackend("http://localhost:3000", async () => "x").chat).toBe("members");
  });
});
