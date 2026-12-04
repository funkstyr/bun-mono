import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

import type { StateSnapshotPayload } from "@projects/room-protocol/royalty";

import type { Card } from "./engine";
import { RoyaltyRoom } from "./royalty-room";

afterEach(cleanup);

const NEXT = "Kq7mZp2rTx";

const BOT = { kind: "bot", strategy: "hard" } as const;

function actions() {
  return {
    onClaim: vi.fn<() => void>(),
    onRelease: vi.fn<() => void>(),
    onStart: vi.fn<() => void>(),
    onPlay: vi.fn<(cards: ReadonlyArray<Card>) => void>(),
    onPass: vi.fn<() => void>(),
    onAsk: vi.fn<(card: Card) => void>(),
    onReturn: vi.fn<(cards: ReadonlyArray<Card>) => void>(),
    onCloseRoom: vi.fn<() => void>(),
    onPlayAgain: vi.fn<() => void>(),
    onJoinNextRoom: vi.fn<(slug: string) => void>(),
  };
}

// A closed Room's Table, as the host (`host`) or anyone else sees it.
function closedTable(host: boolean, nextRoom: string | null = null): StateSnapshotPayload {
  return {
    phase: "between_games",
    gameNumber: 2,
    turn: null,
    seats: ([0, 1, 2, 3] as const).map((seat) => ({
      seat,
      occupant: BOT,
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
    closed: { gamesPlayed: 2, roleCounts: { king: 1, queen: 1, third: 0, joker: 0 } },
    nextRoom,
  };
}

async function summary(): Promise<HTMLElement> {
  return screen.findByRole("dialog", { name: "Session summary" });
}

test("offers the host Play again in their session summary", async () => {
  const room = actions();

  render(<RoyaltyRoom table={closedTable(true)} connection="open" {...room} />);

  fireEvent.click(within(await summary()).getByRole("button", { name: "Play again" }));

  expect(room.onPlayAgain).toHaveBeenCalledOnce();
});

test("keeps Play again on the page after the summary is dismissed", async () => {
  const room = actions();

  render(<RoyaltyRoom table={closedTable(true)} connection="open" {...room} />);

  fireEvent.click(within(await summary()).getByRole("button", { name: "Done" }));
  fireEvent.click(await screen.findByRole("button", { name: "Play again" }));

  expect(room.onPlayAgain).toHaveBeenCalledOnce();
});

test("offers no Play again to anyone but the host", async () => {
  render(<RoyaltyRoom table={closedTable(false)} connection="open" {...actions()} />);

  await summary();

  expect(screen.queryByRole("button", { name: "Play again" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Join the next game" })).toBeNull();
});

test("takes everyone else to the host's next Room with Join the next game", async () => {
  const room = actions();

  render(<RoyaltyRoom table={closedTable(false, NEXT)} connection="open" {...room} />);

  fireEvent.click(within(await summary()).getByRole("button", { name: "Join the next game" }));

  expect(room.onJoinNextRoom).toHaveBeenCalledWith(NEXT);
  expect(screen.queryByRole("button", { name: "Play again" })).toBeNull();
});

test("shows the host who comes back the next Room, not Play again", async () => {
  render(<RoyaltyRoom table={closedTable(true, NEXT)} connection="open" {...actions()} />);

  expect(within(await summary()).getByRole("button", { name: "Join the next game" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Play again" })).toBeNull();
});

test("holds Play again while the next Room is on its way", async () => {
  render(
    <RoyaltyRoom table={closedTable(true)} connection="open" playAgainPending {...actions()} />,
  );

  const button = within(await summary()).getByRole("button", { name: "Play again" });

  expect(button.hasAttribute("disabled")).toBe(true);
});
