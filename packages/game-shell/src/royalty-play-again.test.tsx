import { act, cleanup, fireEvent, screen } from "@testing-library/react";
import { type } from "arktype";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  FakeWebSocket,
  forgetSockets,
  latestSocket,
  openedSockets,
} from "@projects/config/fake-websocket";

import { guestRoomBackend, serverRoomBackend } from "./room-backend";
import type { RoomBackend, RoomKind } from "./room-backend";
import type { RoomSearch } from "./room-search";
import { RoyaltyRoomPage } from "./royalty-room-page";
import { renderInRouter } from "./testing/render-in-router";

const NEXT = "Kq7mZp2rTx";

const NO_SEARCH: RoomSearch = {};

type CreateRoom = (kind: RoomKind) => Promise<string>;

beforeEach(() => {
  vi.stubGlobal("WebSocket", FakeWebSocket);
});

afterEach(() => {
  cleanup();
  forgetSockets();
  vi.unstubAllGlobals();
});

function frame(event: { kind: string; payload: object }): string {
  return JSON.stringify({ ...event, id: "e", ts: 0, position: 0, from: null, durable: false });
}

// A closed Room's Table: the viewer is its host or not; `nextRoom` once the
// host has played again.
function closedTable(host: boolean, nextRoom: string | null = null): string {
  return frame({
    kind: "royalty.state_snapshot",
    payload: {
      phase: "between_games",
      gameNumber: 1,
      turn: null,
      seats: [0, 1, 2, 3].map((seat) => ({
        seat,
        occupant: { kind: "bot", strategy: "hard" },
        cardCount: 0,
        finished: true,
        passed: false,
      })),
      top: null,
      lastPlayer: null,
      log: [],
      titles: null,
      mySeat: null,
      myHand: null,
      host,
      closed: { gamesPlayed: 1, roleCounts: { king: 1, queen: 0, third: 0, joker: 0 } },
      nextRoom,
    },
  });
}

async function openClosedRoom(backend: RoomBackend, table: string) {
  const router = await renderInRouter(
    () => <RoyaltyRoomPage slug="roy1" search={NO_SEARCH} backend={backend} />,
    "/royalty/m/roy1",
  );

  await vi.waitFor(() => expect(openedSockets()).toBeGreaterThan(0));
  act(() => latestSocket().accept());
  act(() => latestSocket().deliver(table));

  return router;
}

// What these tests read of a frame the page sent.
const sentIntent = type({ kind: "string", payload: { "nextSlug?": "string" } });

function sentIntents(): Array<typeof sentIntent.infer> {
  return latestSocket().sent.map((raw) => sentIntent.assert(JSON.parse(raw)));
}

describe("RoyaltyRoomPage — Play again", () => {
  it("opens a Royalty Room for the host, points the closed Room at it, then goes there", async () => {
    const createRoom = vi.fn<CreateRoom>(async () => NEXT);

    const router = await openClosedRoom(
      serverRoomBackend("https://api.example", createRoom),
      closedTable(true),
    );

    fireEvent.click(await screen.findByRole("button", { name: "Play again" }));

    await vi.waitFor(() =>
      expect(sentIntents()).toContainEqual(
        expect.objectContaining({ kind: "royalty.play_again", payload: { nextSlug: NEXT } }),
      ),
    );
    expect(createRoom).toHaveBeenCalledWith("royalty");

    act(() => latestSocket().deliver(frame({ kind: "room.next", payload: { slug: NEXT } })));

    await vi.waitFor(() => expect(router.state.location.pathname).toBe(`/royalty/m/${NEXT}`));
  });

  it("picks a fresh slug for a guest host, which the closed Room founds for them", async () => {
    await openClosedRoom(guestRoomBackend("https://rooms.example"), closedTable(true));

    fireEvent.click(await screen.findByRole("button", { name: "Play again" }));

    await vi.waitFor(() => {
      const intent = sentIntents().find((sent) => sent.kind === "royalty.play_again");

      expect(intent).toMatchObject({
        payload: { nextSlug: expect.stringMatching(/^[A-Za-z0-9]{10}$/) },
      });
    });
  });

  it("doesn't follow a next Room this client didn't ask for", async () => {
    const router = await openClosedRoom(
      guestRoomBackend("https://rooms.example"),
      closedTable(true),
    );

    act(() => latestSocket().deliver(frame({ kind: "room.next", payload: { slug: NEXT } })));

    expect(router.state.location.pathname).toBe("/royalty/m/roy1");
  });

  it("opens one Room however often the host clicks, and lets them retry once refused", async () => {
    const createRoom = vi.fn<CreateRoom>(async () => NEXT);

    await openClosedRoom(serverRoomBackend("https://api.example", createRoom), closedTable(true));

    const button = await screen.findByRole("button", { name: "Play again" });

    fireEvent.click(button);
    await vi.waitFor(() => expect(sentIntents()).toHaveLength(1));
    fireEvent.click(button);

    expect(createRoom).toHaveBeenCalledOnce();
    expect(button.hasAttribute("disabled")).toBe(true);

    act(() =>
      latestSocket().deliver(
        frame({
          kind: "room.intent_rejected",
          payload: { intentId: "x", reason: "next_room_unavailable" },
        }),
      ),
    );

    await vi.waitFor(() => expect(button.hasAttribute("disabled")).toBe(false));
  });

  it("keeps waiting through a rejection that isn't Play again's", async () => {
    await openClosedRoom(
      serverRoomBackend(
        "https://api.example",
        vi.fn<CreateRoom>(async () => NEXT),
      ),
      closedTable(true),
    );

    const button = await screen.findByRole("button", { name: "Play again" });

    fireEvent.click(button);
    await vi.waitFor(() => expect(sentIntents()).toHaveLength(1));

    act(() =>
      latestSocket().deliver(
        frame({ kind: "room.intent_rejected", payload: { intentId: "x", reason: "room_closed" } }),
      ),
    );

    expect(button.hasAttribute("disabled")).toBe(true);
  });

  it("toasts when the host can't open a Room, and sends nothing", async () => {
    const createRoom = vi.fn<CreateRoom>(async () => {
      throw new Error("Leave one first.");
    });

    await openClosedRoom(serverRoomBackend("https://api.example", createRoom), closedTable(true));

    fireEvent.click(await screen.findByRole("button", { name: "Play again" }));

    expect(await screen.findByText("Leave one first.")).toBeTruthy();
    expect(sentIntents()).toEqual([]);
  });

  it("takes everyone else to the next Room with Join the next game", async () => {
    const router = await openClosedRoom(
      guestRoomBackend("https://rooms.example"),
      closedTable(false, NEXT),
    );

    fireEvent.click(await screen.findByRole("button", { name: "Join the next game" }));

    await vi.waitFor(() => expect(router.state.location.pathname).toBe(`/royalty/m/${NEXT}`));
  });
});
