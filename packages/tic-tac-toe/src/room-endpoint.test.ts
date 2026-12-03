import { describe, expect, it } from "vitest";

import { newGuestRoomSlug, roomSocketOptions } from "./room-endpoint";

describe("roomSocketOptions", () => {
  it("targets the Bun server's Room path when no room host is set", () => {
    const options = roomSocketOptions("abc123", {
      serverUrl: "https://api.example.com",
      roomHost: undefined,
      guestSecret: () => "unused",
    });

    expect(options).toEqual({
      host: "api.example.com",
      room: "abc123",
      basePath: "ws/room/abc123",
      protocol: "wss",
    });
  });

  it("targets the room host as a guest, asking for a private Room, when one is set", () => {
    const options = roomSocketOptions("abc123", {
      serverUrl: "http://localhost:3000",
      roomHost: "http://localhost:8787",
      guestSecret: () => "secret-1234567890abcdef",
    });

    expect(options).toEqual({
      host: "localhost:8787",
      room: "abc123",
      basePath: "ws/room/abc123",
      protocol: "ws",
      query: { kind: "tictactoe", guest: "secret-1234567890abcdef", visibility: "private" },
    });
  });

  it("asks the room host for a public Room when the guest opens one", () => {
    const options = roomSocketOptions("abc123", {
      serverUrl: "http://localhost:3000",
      roomHost: "http://localhost:8787",
      guestSecret: () => "secret-1234567890abcdef",
      visibility: "public",
    });

    expect(options.query?.["visibility"]).toBe("public");
  });
});

describe("roomSocketOptions for another kind", () => {
  it("founds a guest Room as the kind it's asked for", () => {
    const options = roomSocketOptions("abc123", {
      serverUrl: "http://localhost:3000",
      roomHost: "http://localhost:8787",
      guestSecret: () => "secret-1234567890abcdef",
      kind: "royalty",
    });

    expect(options.query).toEqual({
      kind: "royalty",
      guest: "secret-1234567890abcdef",
      visibility: "private",
    });
  });
});

describe("newGuestRoomSlug", () => {
  it("makes a 10-character slug the worker accepts", () => {
    expect(newGuestRoomSlug()).toMatch(/^[A-Za-z0-9]{10}$/);
  });

  it("makes a different slug each time", () => {
    expect(newGuestRoomSlug()).not.toBe(newGuestRoomSlug());
  });
});
