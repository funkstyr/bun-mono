import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

import type { StateSnapshotPayload } from "@projects/room-protocol/royalty";

import type { Card } from "./engine";
import { RoyaltyRoom } from "./royalty-room";

afterEach(cleanup);

function noActions() {
  return {
    onClaim: vi.fn<() => void>(),
    onRelease: vi.fn<() => void>(),
    onStart: vi.fn<() => void>(),
    onPlay: vi.fn<(cards: ReadonlyArray<Card>) => void>(),
    onPass: vi.fn<() => void>(),
    onAsk: vi.fn<(card: Card) => void>(),
    onReturn: vi.fn<(cards: ReadonlyArray<Card>) => void>(),
    onCloseRoom: vi.fn<() => void>(),
  };
}

const BOT = { kind: "bot", strategy: "hard" } as const;

const ME = { kind: "human", userId: "g-me" } as const;

// Game 3 just ended; the viewer holds South (seat 2) unless `mySeat` says
// otherwise.
function decided(title: "king" | "queen" | "third" | "joker", mySeat: 2 | null = 2) {
  const others = (["king", "queen", "third", "joker"] as const).filter((t) => t !== title);

  return table({
    phase: "between_games",
    turn: null,
    mySeat,
    myHand: mySeat === null ? null : [],
    titles: { 0: others[0]!, 1: others[1]!, 2: title, 3: others[2]! },
  });
}

function table(overrides: Partial<StateSnapshotPayload> = {}): StateSnapshotPayload {
  return {
    phase: "playing",
    gameNumber: 3,
    turn: 2,
    seats: [
      { seat: 0, occupant: BOT, cardCount: 0, finished: true, passed: false },
      { seat: 1, occupant: BOT, cardCount: 0, finished: true, passed: false },
      { seat: 2, occupant: ME, cardCount: 0, finished: true, passed: false },
      { seat: 3, occupant: BOT, cardCount: 3, finished: false, passed: false },
    ],
    top: null,
    lastPlayer: null,
    log: [],
    titles: null,
    mySeat: null,
    myHand: null,
    ...overrides,
  };
}

// The confetti canvas: the only one the Room draws.
function confetti(): HTMLElement | null {
  return screen.queryByTestId("king-confetti");
}

test("fires confetti when the viewer finishes a Game as King", () => {
  render(<RoyaltyRoom table={decided("king")} connection="open" {...noActions()} />);

  expect(screen.getByText("You're King!")).toBeTruthy();
  expect(confetti()).not.toBeNull();
});

test("keeps the King's confetti going as the next deal comes in", () => {
  const { rerender } = render(
    <RoyaltyRoom table={decided("king")} connection="open" {...noActions()} />,
  );

  rerender(
    <RoyaltyRoom table={table({ gameNumber: 4, mySeat: 2 })} connection="open" {...noActions()} />,
  );

  expect(confetti()).not.toBeNull();
});

test("names any other finish in a muted line, with no confetti", () => {
  render(<RoyaltyRoom table={decided("queen")} connection="open" {...noActions()} />);

  expect(screen.getByText("You finished Queen").className).toContain("text-muted-foreground");
  expect(confetti()).toBeNull();
});

test("consoles a Joker with the small badge and no animation", () => {
  render(<RoyaltyRoom table={decided("joker")} connection="open" {...noActions()} />);

  expect(screen.getByText("Joker — better luck next round")).toBeTruthy();
  expect(confetti()).toBeNull();
});

test("shows a Spectator every Title but no confetti", () => {
  render(<RoyaltyRoom table={decided("king", null)} connection="open" {...noActions()} />);

  expect(screen.queryByText("You're King!")).toBeNull();
  expect(screen.getAllByText("King").length).toBeGreaterThan(0);
  expect(confetti()).toBeNull();
});

test("lets the host close the Room once they confirm", async () => {
  const actions = noActions();

  render(<RoyaltyRoom table={table({ host: true })} connection="open" {...actions} />);

  fireEvent.click(screen.getByRole("button", { name: "Close Room" }));

  const confirm = await screen.findByRole("alertdialog");

  fireEvent.click(within(confirm).getByRole("button", { name: "Close it" }));

  expect(actions.onCloseRoom).toHaveBeenCalledOnce();
});

test("offers no Close Room to anyone but the host", () => {
  render(<RoyaltyRoom table={table({ host: false })} connection="open" {...noActions()} />);

  expect(screen.queryByRole("button", { name: "Close Room" })).toBeNull();
});

test("shows every viewer their session summary once the Room is closed", async () => {
  const closed = table({
    host: true,
    closed: { gamesPlayed: 3, roleCounts: { king: 2, queen: 0, third: 0, joker: 1 } },
  });

  render(<RoyaltyRoom table={closed} connection="closed" {...noActions()} />);

  const summary = await screen.findByRole("dialog", { name: "Session summary" });

  expect(summary.textContent).toContain("Games played3");
  expect(summary.textContent).toContain("King2");
  expect(screen.getByText("The host closed this Room.")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Close Room" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Take a seat" })).toBeNull();
});

test("brings the summary back after it is dismissed", async () => {
  const closed = table({
    closed: { gamesPlayed: 0, roleCounts: { king: 0, queen: 0, third: 0, joker: 0 } },
  });

  render(<RoyaltyRoom table={closed} connection="closed" {...noActions()} />);

  const summary = await screen.findByRole("dialog", { name: "Session summary" });

  fireEvent.click(within(summary).getByRole("button", { name: "Done" }));
  fireEvent.click(await screen.findByRole("button", { name: "Session summary" }));

  expect(await screen.findByRole("dialog", { name: "Session summary" })).toBeTruthy();
});
