import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { toast } from "@projects/core-ui/toast";

import { OpenRoomPage } from "./open-room-page";
import { guestRoomBackend } from "./room-backend";
import type { RoomBackend } from "./room-backend";
import { renderInRouter } from "./testing/render-in-router";

const HOST = "https://rooms.example";

// A Bun-server-like backend: opening a Room creates one, and there is no Lobby.
function backendWithoutLobby(openRoom: RoomBackend["openRoom"]): RoomBackend {
  return {
    openRoom,
    socketOptionsFor: () => () => ({ host: "", room: "", basePath: "", protocol: "ws" }),
  };
}

// The Lobby answers with no open games.
function emptyLobby(): void {
  vi.stubGlobal(
    "fetch",
    vi.fn<typeof globalThis.fetch>(async () => Response.json({ rooms: [] })),
  );
}

afterEach(() => {
  act(() => {
    toast.dismiss();
  });

  cleanup();
  vi.unstubAllGlobals();
});

describe("OpenRoomPage", () => {
  it("says online play isn't available when the app has no Room backend", async () => {
    await renderInRouter(() => <OpenRoomPage kind="royalty" backend={undefined} />);

    expect(screen.getByRole("heading", { name: "Online play isn't available here" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Play the bots instead" })).toBeTruthy();
  });

  it("opens a Room on the backend and goes to it", async () => {
    const openRoom = vi.fn<RoomBackend["openRoom"]>(async () => "srv-slug");

    const router = await renderInRouter(() => (
      <OpenRoomPage kind="royalty" backend={backendWithoutLobby(openRoom)} />
    ));

    fireEvent.click(screen.getByRole("button", { name: "Open a Room" }));

    await waitFor(() => expect(router.state.location.pathname).toBe("/royalty/m/srv-slug"));
    expect(openRoom).toHaveBeenCalledWith("royalty");
  });

  it("hides Visibility, Quick match and Open games without a Lobby", async () => {
    await renderInRouter(() => (
      <OpenRoomPage kind="tictactoe" backend={backendWithoutLobby(async () => "x")} />
    ));

    expect(screen.queryByRole("radiogroup", { name: "Room visibility" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Quick match" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Open games" })).toBeNull();
  });

  it("says so when the backend can't open a Room", async () => {
    await renderInRouter(() => (
      <OpenRoomPage
        kind="tictactoe"
        backend={backendWithoutLobby(async () => {
          throw new Error("Sign in to open a Room");
        })}
      />
    ));

    fireEvent.click(screen.getByRole("button", { name: "Open a Room" }));

    expect(await screen.findByText("Sign in to open a Room")).toBeTruthy();
  });

  it("lists Open games and offers Quick match with a Lobby", async () => {
    emptyLobby();

    await renderInRouter(() => <OpenRoomPage kind="royalty" backend={guestRoomBackend(HOST)} />);

    expect(screen.getByRole("heading", { name: "Open games" })).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Quick match" }).length).toBeGreaterThan(0);
  });

  it("founds a public Room when public is picked", async () => {
    emptyLobby();

    const router = await renderInRouter(() => (
      <OpenRoomPage kind="tictactoe" backend={guestRoomBackend(HOST)} />
    ));

    fireEvent.click(screen.getByRole("radio", { name: "Public" }));
    fireEvent.click(screen.getByRole("button", { name: "Open a Room" }));

    await waitFor(() =>
      expect(router.state.location.pathname).toMatch(/^\/tic-tac-toe\/m\/\w{10}$/),
    );
    expect(router.state.location.search).toEqual({ visibility: "public" });
  });
});
