import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

import { createAgent } from "@projects/core-ui/ui-agent";
import type { StateSnapshotPayload } from "@projects/room-protocol/royalty";

import type { Card } from "./engine";
import { RoyaltyRoom } from "./royalty-room";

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

const agent = createAgent();

afterEach(cleanup);

const BOT = { kind: "bot", strategy: "hard" } as const;

function table(overrides: Partial<StateSnapshotPayload> = {}): StateSnapshotPayload {
  return {
    phase: "playing",
    gameNumber: 3,
    turn: 2,
    seats: [
      { seat: 0, occupant: BOT, cardCount: 12, finished: false, passed: false },
      { seat: 1, occupant: BOT, cardCount: 13, finished: false, passed: true },
      { seat: 2, occupant: BOT, cardCount: 13, finished: false, passed: false },
      { seat: 3, occupant: BOT, cardCount: 13, finished: false, passed: false },
    ],
    top: { type: "single", cards: [{ rank: 7, suit: "H" }] },
    lastPlayer: 0,
    log: [
      {
        tick: 0,
        seat: 0,
        action: "play",
        hand: { type: "single", cards: [{ rank: 7, suit: "H" }] },
      },
      { tick: 1, seat: 1, action: "pass" },
    ],
    titles: null,
    mySeat: null,
    myHand: null,
    ...overrides,
  };
}

function meters() {
  return agent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component === "meter")
    .map((entry) => ({ label: entry.label, value: entry.value }));
}

test("an agent reads all four seats' card counts and whose turn it is", async () => {
  render(<RoyaltyRoom table={table()} connection="open" {...noActions()} />);

  await screen.findByText("Game 3");

  expect(meters()).toEqual([
    { label: "North", value: 12 },
    { label: "East, passed", value: 13 },
    { label: "South, their turn", value: 13 },
    { label: "West", value: 13 },
  ]);
});

test("shows the hand to beat and the play log", async () => {
  render(<RoyaltyRoom table={table()} connection="open" {...noActions()} />);

  expect(await screen.findByText("Top — North")).toBeTruthy();
  expect(screen.getByRole("button", { name: /Play log/ }).textContent).toContain("(2)");
});

test("names each seat's Title once a Game is decided", async () => {
  const decided = table({
    phase: "between_games",
    turn: null,
    titles: { 0: "king", 1: "queen", 2: "third", 3: "joker" },
  });

  render(<RoyaltyRoom table={decided} connection="open" {...noActions()} />);

  await screen.findByText("Game 3");

  expect(meters().map((m) => m.label)).toEqual([
    "North, King",
    "East, Queen, passed",
    "South, 3rd",
    "West, Joker",
  ]);
  // A table of bots deals no next Game, so its results count nothing down.
  expect(screen.getByRole("dialog", { name: "Game over" })).toBeTruthy();
  expect(screen.queryByText("Next Game starting…")).toBeNull();
});

test("says the game server can't be reached while the table never arrives", () => {
  render(<RoyaltyRoom table={null} connection="unavailable" {...noActions()} />);

  expect(screen.getByRole("alert").textContent).toMatch(/Can’t reach the game server/);
  expect(screen.getByRole("status").textContent).toBe("Unavailable");
});

test("waits for the table, then shows the lobby until the first deal", () => {
  const { rerender } = render(
    <RoyaltyRoom table={null} connection="connecting" {...noActions()} />,
  );

  expect(screen.getByText("Connecting to the table…")).toBeTruthy();

  rerender(
    <RoyaltyRoom
      table={table({ phase: "waiting", gameNumber: 0 })}
      connection="open"
      {...noActions()}
    />,
  );

  expect(screen.getByText(/Waiting in the lobby/)).toBeTruthy();
});

test("says so when the connection drops", () => {
  render(<RoyaltyRoom table={table()} connection="closed" {...noActions()} />);

  expect(screen.getByRole("status").textContent).toContain("Reconnecting");
});

const ME = { kind: "human", userId: "g-me" } as const;

test("a spectator with an open bot Seat can take it", async () => {
  const actions = noActions();

  render(<RoyaltyRoom table={table()} connection="open" {...actions} />);

  screen.getByRole("button", { name: "Take a seat" }).click();

  expect(actions.onClaim).toHaveBeenCalledOnce();
  expect(screen.getByText(/join from the next Game/)).toBeTruthy();
});

test("a queued Player sees their place, can leave the queue, and can't claim twice", () => {
  const actions = noActions();

  render(
    <RoyaltyRoom
      table={table({ queued: true, waiting: 3, queuePosition: 2 })}
      connection="open"
      {...actions}
    />,
  );

  expect(screen.getByText(/You're #2 in the queue/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Take a seat" })).toBeNull();

  screen.getByRole("button", { name: "Leave queue" }).click();

  expect(actions.onRelease).toHaveBeenCalledOnce();
});

// Every Seat held by a human Player, none of them the viewer.
function humans(): StateSnapshotPayload["seats"] {
  return ([0, 1, 2, 3] as const).map((seat) => ({
    seat,
    occupant: { kind: "human", userId: `g-${seat}` },
    cardCount: 13,
    finished: false,
    passed: false,
  }));
}

test("a watcher at a table of four Players can join the queue", () => {
  const actions = noActions();

  render(
    <RoyaltyRoom table={table({ seats: humans(), waiting: 2 })} connection="open" {...actions} />,
  );

  expect(screen.getByText(/Every Seat is taken/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Take a seat" })).toBeNull();

  screen.getByRole("button", { name: "Join queue" }).click();

  expect(actions.onClaim).toHaveBeenCalledOnce();
});

test("a watcher is told when the queue is full, and can only watch", () => {
  render(
    <RoyaltyRoom
      table={table({ seats: humans(), waiting: 8 })}
      connection="open"
      {...noActions()}
    />,
  );

  expect(screen.getByText(/The queue is full/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Join queue" })).toBeNull();
});

test("anyone in the lobby can deal the first Game", () => {
  const actions = noActions();
  const lobby = table({ phase: "waiting", gameNumber: 0, turn: null, top: null, log: [] });

  render(<RoyaltyRoom table={lobby} connection="open" {...actions} />);

  screen.getByRole("button", { name: "Deal the first Game" }).click();

  expect(actions.onStart).toHaveBeenCalledOnce();
});

test("a seated Player sees their hand and plays a Hand that beats the top", async () => {
  const actions = noActions();
  const seats = table().seats;
  const seatTwo = seats[2]!;

  seats[2] = { ...seatTwo, occupant: ME };

  const mine = table({
    seats,
    mySeat: 2,
    myHand: [
      { rank: 5, suit: "C" },
      { rank: 9, suit: "S" },
    ],
  });

  render(<RoyaltyRoom table={mine} connection="open" {...actions} />);

  expect(screen.getByRole("region", { name: "Your seat" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Game actions" }));
  fireEvent.click(screen.getByRole("menuitem", { name: "Leave seat" }));

  expect(actions.onRelease).toHaveBeenCalledOnce();

  await screen.findByRole("listbox", { name: /Your hand/ });

  const hand = agent.snapshot().find((entry) => entry.label?.startsWith("Your hand"));
  // The 5 can't beat the 7 on top: Play stays off, so nothing is sent.
  await agent.act({
    steps: [
      { ref: hand?.ref ?? "", action: "setValue", args: [["5C"]] },
      { ref: "Play single", action: "press" },
    ],
  });

  expect(actions.onPlay).not.toHaveBeenCalled();

  const result = await agent.act({
    steps: [
      { ref: hand?.ref ?? "", action: "setValue", args: [["9S"]] },
      { ref: "Play single", action: "press" },
    ],
  });

  expect(result.error?.message).toBeUndefined();
  expect(actions.onPlay).toHaveBeenCalledWith([{ rank: 9, suit: "S" }]);
});

// A table of four Players where only Seat 1 is in its Player's first Game.
function oneNewcomer(): StateSnapshotPayload["seats"] {
  return humans().map((seat) => Object.assign(seat, { protectedGames: seat.seat === 1 ? 1 : 0 }));
}

test("a Seat in its Player's first Game is marked safe from Rotation", () => {
  render(
    <RoyaltyRoom table={table({ seats: oneNewcomer() })} connection="open" {...noActions()} />,
  );

  expect(screen.getAllByText("Safe this Game")).toHaveLength(1);
});

test("the Player who rotated in is told they took the Joker's Seat", () => {
  const rotation = { seat: 1, viewer: "in" } as const;

  render(
    <RoyaltyRoom
      table={table({ seats: oneNewcomer(), mySeat: 1, rotation })}
      connection="open"
      {...noActions()}
    />,
  );

  expect(screen.getByText(/You took the East Seat from the last Game's Joker/)).toBeTruthy();
});

test("the Joker who rotated out is told they're back in the queue", () => {
  const rotation = { seat: 1, viewer: "out" } as const;

  render(
    <RoyaltyRoom
      table={table({ seats: oneNewcomer(), queued: true, queuePosition: 3, rotation })}
      connection="open"
      {...noActions()}
    />,
  );

  expect(screen.getByText(/You finished Joker and gave up the East Seat/)).toBeTruthy();
  expect(screen.getByText(/You're #3 in the queue/)).toBeTruthy();
});

test("everyone else sees which Seat changed hands", () => {
  const rotation = { seat: 1, viewer: "other" } as const;

  render(
    <RoyaltyRoom
      table={table({ seats: oneNewcomer(), rotation })}
      connection="open"
      {...noActions()}
    />,
  );

  expect(screen.getByText(/The East Seat rotated/)).toBeTruthy();
});

// Between Games: the King (North) asks the Joker (West); one hit, one miss.
function inTribute(
  mySeat: StateSnapshotPayload["mySeat"],
  step: "ask" | "return" = "ask",
): StateSnapshotPayload {
  const seats = table().seats;

  if (mySeat !== null) {
    seats[mySeat] = { ...seats[mySeat]!, occupant: ME };
  }

  return table({
    phase: "tribute",
    turn: null,
    top: null,
    lastPlayer: null,
    log: [],
    seats,
    titles: { 0: "king", 1: "queen", 2: "third", 3: "joker" },
    mySeat,
    myHand:
      mySeat === null
        ? null
        : [
            { rank: 3, suit: "C" },
            { rank: 4, suit: "D" },
            { rank: "2", suit: "H" },
          ],
    tribute: {
      role: "king",
      whoseAsk: 0,
      target: 3,
      step,
      asksUsed: step === "ask" ? 2 : 4,
      askCap: 4,
      cardsToReceive: 2,
      returnsRemaining: step === "ask" ? 2 : 1,
      previousAttempts: [
        { rank: "A", suit: "S", hit: false },
        { rank: "2", suit: "H", hit: true },
      ],
    },
  });
}

test("the King asks for a card from the tribute grid, their hand in the dock; known cards can't be asked for", async () => {
  const actions = noActions();

  render(<RoyaltyRoom table={inTribute(0)} connection="open" {...actions} />);

  expect(screen.getByRole("button", { name: "2♥ received" })).toHaveProperty("disabled", true);
  expect(screen.getByRole("button", { name: "A♠ missed" })).toHaveProperty("disabled", true);
  expect(screen.getByRole("button", { name: "3♣ in the asker's hand" })).toHaveProperty(
    "disabled",
    true,
  );

  screen.getByRole("button", { name: "Ask for K♥" }).click();

  expect(actions.onAsk).toHaveBeenCalledWith({ rank: "K", suit: "H" });
  expect(
    screen.getByRole("listbox", { name: /^Your hand/ }).querySelectorAll('[role="option"]'),
  ).toHaveLength(3);
  // A phone's rank-then-suit picker (CSS shows it below 640px of game area, the grid above).
  expect(screen.getByRole("region", { name: "Ask for a card" })).toBeTruthy();
});

test("the King returns as many cards as they received, picked from the fan", async () => {
  const actions = noActions();

  render(<RoyaltyRoom table={inTribute(0, "return")} connection="open" {...actions} />);

  await screen.findByRole("listbox", { name: /Cards to return/ });

  const pick = agent.snapshot().find((entry) => entry.label?.startsWith("Cards to return"));

  await agent.act({ steps: [{ ref: pick?.ref ?? "", action: "setValue", args: [["3C"]] }] });

  (await screen.findByRole("button", { name: "Return 1" })).click();

  expect(actions.onReturn).toHaveBeenCalledWith([{ rank: 3, suit: "C" }]);
});

test("a Spectator watches the tribute: who asks whom, every hit and miss, and no cards to ask", () => {
  render(<RoyaltyRoom table={inTribute(null)} connection="open" {...noActions()} />);

  expect(meters()).toContainEqual({
    label: "King tribute: North (King) asks West (Joker) for a card — 1 of 2 received",
    value: 1,
  });
  expect(screen.getByRole("button", { name: "2♥ received" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "A♠ missed" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: /^Ask for/ })).toBeNull();
  expect(screen.queryByRole("listbox", { name: /^Your hand/ })).toBeNull();
});
