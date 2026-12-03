import { cleanup, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  FakeWebSocket,
  forgetSockets,
  latestSocket,
  openedSockets,
} from "@projects/config/fake-websocket";

import { guestRoomBackend, serverRoomBackend } from "./room-backend";
import type { RoomSearch } from "./room-search";
import { RoyaltyRoomPage } from "./royalty-room-page";
import { renderInRouter } from "./testing/render-in-router";
import { TicTacToeRoomPage } from "./tic-tac-toe-room-page";

const guests = guestRoomBackend("https://rooms.example");

const NO_SEARCH: RoomSearch = {};

const PUBLIC: RoomSearch = { visibility: "public" };

beforeEach(() => {
  vi.stubGlobal("WebSocket", FakeWebSocket);
});

afterEach(() => {
  cleanup();
  forgetSockets();
  vi.unstubAllGlobals();
});

// The URL of the Room socket the page opened (PartySocket connects on a
// later tick).
async function socketUrl(): Promise<URL> {
  await vi.waitFor(() => expect(openedSockets()).toBeGreaterThan(0));

  return new URL(latestSocket().url);
}

describe("TicTacToeRoomPage", () => {
  it("joins the Room by its slug, as a private Room unless asked", async () => {
    await renderInRouter(() => (
      <TicTacToeRoomPage slug="ttt-1" search={NO_SEARCH} backend={guests} />
    ));

    const url = await socketUrl();

    expect(url.pathname).toBe("/ws/room/ttt-1");
    expect(url.searchParams.get("kind")).toBe("tictactoe");
    expect(url.searchParams.get("visibility")).toBe("private");
  });

  it("founds the Room public when its link asks", async () => {
    await renderInRouter(() => <TicTacToeRoomPage slug="ttt-1" search={PUBLIC} backend={guests} />);

    expect((await socketUrl()).searchParams.get("visibility")).toBe("public");
  });

  it("says online play isn't available without a Room backend", async () => {
    await renderInRouter(() => (
      <TicTacToeRoomPage slug="ttt-1" search={NO_SEARCH} backend={undefined} />
    ));

    expect(screen.getByRole("link", { name: "Play the bot instead" })).toBeTruthy();
  });
});

describe("RoyaltyRoomPage", () => {
  it("founds a public Royalty Room when its link asks", async () => {
    await renderInRouter(() => <RoyaltyRoomPage slug="roy-1" search={PUBLIC} backend={guests} />);

    const url = await socketUrl();

    expect(url.searchParams.get("kind")).toBe("royalty");
    expect(url.searchParams.get("visibility")).toBe("public");
  });

  it("connects to the Bun server with the session on a signed-in backend", async () => {
    const server = serverRoomBackend("http://localhost:3000", async () => "x");

    await renderInRouter(() => (
      <RoyaltyRoomPage slug="roy-1" search={NO_SEARCH} backend={server} />
    ));

    const url = await socketUrl();

    expect(url.href).toMatch(/^ws:\/\/localhost:3000\/ws\/room\/roy-1/);
    expect(url.searchParams.get("guest")).toBeNull();
  });

  it("says online play isn't available without a Room backend", async () => {
    await renderInRouter(() => (
      <RoyaltyRoomPage slug="roy-1" search={NO_SEARCH} backend={undefined} />
    ));

    expect(screen.getByRole("link", { name: "Play the bots instead" })).toBeTruthy();
  });
});
