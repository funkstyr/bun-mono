import { describe, expect, it } from "vitest";

import { stateSnapshotPayload } from "@projects/room-protocol/royalty";
import { applyPlay, classifyHand, dealGame, gameIsOver } from "@projects/royalty/engine";
import type { Card, GameState, Hand, Seat } from "@projects/royalty/engine";
import { royaltyRoomKind } from "@projects/royalty/room";

import { seededRng } from "./choices";
import type { RoyaltySnapshot } from "./room-socket";
import {
  actionable,
  chooseAction,
  chooseMove,
  gameStateFromTable,
  illegalIntent,
  myTurn,
  pickHumans,
  turnWaitMs,
} from "./royalty-view";
import type { RoyaltyIntent } from "./royalty-view";

const SEATS: ReadonlyArray<Seat> = [0, 1, 2, 3];

// The wire's Hand: same shape, mutable arrays.
const wire = (hand: Hand) => ({ type: hand.type, cards: [...hand.cards] });

// The Table one Seat's player sees: every count, only their own cards.
function tableFor(game: GameState, mySeat: Seat): RoyaltySnapshot {
  return {
    phase: "playing",
    gameNumber: 1,
    turn: game.turn,
    seats: SEATS.map((seat) => ({
      seat,
      occupant: { kind: "bot", strategy: "hard" },
      cardCount: game.players[seat].hand.length,
      finished: game.players[seat].finishedAt !== null,
      passed: game.trick.passedThisTrick.has(seat),
    })),
    top: game.trick.top === null ? null : wire(game.trick.top),
    lastPlayer: game.trick.lastPlayer,
    log: game.log.map((entry) =>
      entry.action === "play" ? { ...entry, hand: wire(entry.hand) } : entry,
    ),
    titles: null,
    mySeat,
    myHand: [...game.players[mySeat].hand],
  };
}

const held = (hand: ReadonlyArray<Card>, card: Card) =>
  hand.some((c) => c.rank === card.rank && c.suit === card.suit);

// The cards of a play; throws on a pass, so a test fails loudly.
function cardsOf(move: RoyaltyIntent | null): ReadonlyArray<Card> {
  if (move?.kind !== "royalty.play_hand") {
    throw new Error(`expected a play, got ${move?.kind ?? "nothing"}`);
  }

  return move.payload.cards;
}

const dealt = dealGame(7, 0);

// A Game one play in, so the next Seat must beat a single.
function afterALead(): GameState {
  const lead = cardsOf(chooseMove(tableFor(dealt, 0), "easy"));
  const hand = classifyHand(dealt.players[0].hand.filter((c) => held(lead, c)));

  if (hand === null) {
    throw new Error("expected a Hand");
  }

  return applyPlay(dealt, 0, { kind: "play", hand });
}

describe("gameStateFromTable", () => {
  it("gives the strategy only my hand and opponents' counts", () => {
    const state = gameStateFromTable(tableFor(dealt, 0));

    expect(state?.players[0].hand).toEqual(dealt.players[0].hand);

    for (const seat of [1, 2, 3] as const) {
      expect(state?.players[seat].hand).toHaveLength(dealt.players[seat].hand.length);
    }
  });

  it("is null when it isn't my turn", () => {
    expect(myTurn(tableFor(dealt, 2))).toBe(false);
    expect(gameStateFromTable(tableFor(dealt, 2))).toBeNull();
  });
});

describe("chooseMove", () => {
  it("plays a legal Hand from my hand on a lead", () => {
    for (const strategy of ["easy", "hard"] as const) {
      const cards = cardsOf(chooseMove(tableFor(dealt, 0), strategy));

      expect(cards.every((c) => held(dealt.players[0].hand, c))).toBe(true);
    }
  });

  it("answers a lead with a play or a pass from the next Seat", () => {
    const game = afterALead();
    const move = chooseMove(tableFor(game, game.turn), "hard");

    expect(["royalty.play_hand", "royalty.pass"]).toContain(move?.kind);
  });

  it("is null when it isn't my turn", () => {
    expect(chooseMove(tableFor(dealt, 3), "easy")).toBeNull();
  });
});

describe("illegalIntent", () => {
  it("expects cannot_pass_lead for a pass on a lead", () => {
    const { intent, expected } = illegalIntent(tableFor(dealt, 0), seededRng(1));

    expect(intent.kind).toBe("royalty.pass");
    expect(expected).toEqual(["cannot_pass_lead"]);
  });

  it("sends a card I don't hold when beating, expecting illegal_move or illegal_hand", () => {
    const game = afterALead();
    const table = tableFor(game, game.turn);

    for (let seed = 0; seed < 20; seed += 1) {
      const { intent, expected } = illegalIntent(table, seededRng(seed));

      const cards = cardsOf(intent);

      expect(expected).toEqual(["illegal_move", "illegal_hand"]);
      expect(cards).toHaveLength(1);
      expect(cards.some((c) => held(table.myHand ?? [], c))).toBe(false);
    }
  });
});

describe("turnWaitMs", () => {
  it("covers four slow turns", () => {
    expect(turnWaitMs(4000)).toBe(47_000);
    expect(turnWaitMs(50)).toBe(30_000);
  });
});

describe("pickHumans", () => {
  it("stays in range and reaches both ends", () => {
    const rng = seededRng(3);
    const picks = new Set(Array.from({ length: 200 }, () => pickHumans(rng, { min: 1, max: 3 })));

    expect([...picks].toSorted((a, b) => a - b)).toEqual([1, 2, 3]);
  });
});

// A Room of four Players, run through the server's own reducer: each Player
// moves from their own Table, the way the load client does.
const PLAYERS = ["north", "east", "south", "west"] as const;

const room = royaltyRoomKind.reducer;

type RoomState = ReturnType<typeof room.initialState>;

type RoomIntent = Parameters<typeof room.handle>[1];

// An intent as a Player sends it; the Room numbers it.
type Unnumbered = RoomIntent extends infer I
  ? I extends RoomIntent
    ? Omit<I, "intentId">
    : never
  : never;

function tableOf(state: RoomState, userId: string): RoyaltySnapshot {
  return stateSnapshotPayload.assert(room.view?.(state, userId)?.payload);
}

function send(state: RoomState, unnumbered: Unnumbered, from: string) {
  const intent: RoomIntent = { ...unnumbered, intentId: crypto.randomUUID() };

  return room.handle(state, intent, {
    now: () => 0,
    nextEventId: () => crypto.randomUUID(),
    fromUserId: from,
  });
}

function mustSend(state: RoomState, intent: Unnumbered, from: string) {
  const result = send(state, intent, from);

  if (!result.ok) {
    throw new Error(`${intent.kind} from ${from} rejected: ${result.reason}`);
  }

  return result.state;
}

// The Players who have something to do, each with what they'd send.
function moves(state: RoomState) {
  return PLAYERS.flatMap((userId) => {
    const table = tableOf(state, userId);
    const strategy = userId === "north" || userId === "south" ? "hard" : "easy";
    const intent = actionable(table) ? chooseAction(table, strategy) : null;

    return intent === null ? [] : [{ userId, table, intent }];
  });
}

// Plays every Player's moves until `done`; throws if the Room stalls.
function playUntil(start: RoomState, done: (state: RoomState) => boolean): RoomState {
  let state = start;

  for (let step = 0; !done(state); step += 1) {
    const [next] = moves(state);

    if (next === undefined || step > 500) {
      throw new Error("the Room stalled");
    }

    state = mustSend(state, next.intent, next.userId);
  }

  return state;
}

// A Room whose first Game has just ended: the King's tribute is up.
function inTribute(): RoomState {
  let state = room.initialState({
    id: "room-1",
    slug: "slug-1",
    kind: "royalty",
    name: null,
    createdBy: "north",
    createdAt: 0,
  });

  for (const userId of PLAYERS) {
    state = mustSend(state, { kind: "royalty.claim_seat", payload: {} }, userId);
  }

  state = mustSend(state, { kind: "royalty.start", payload: {} }, "north");

  if (state.game === null) {
    state = mustSend(
      state,
      { kind: "royalty.bot_tick", payload: { action: "deal", seed: 7 } },
      "system",
    );
  }

  state = playUntil(state, (s) => s.game !== null && gameIsOver(s.game));

  return mustSend(
    state,
    { kind: "royalty.bot_tick", payload: { action: "deal", seed: 8 } },
    "system",
  );
}

describe("the Tribute", () => {
  const start = inTribute();

  it("has only the asker act, with an ask for a card they don't hold", () => {
    const [ask, ...others] = moves(start);
    const table = ask?.table;

    expect(table?.phase).toBe("tribute");
    expect(others).toEqual([]);
    expect(table?.mySeat).toBe(table?.tribute?.whoseAsk);
    expect(ask?.intent.kind).toBe("royalty.tribute_ask");
  });

  it("gives everyone else nothing to do", () => {
    const waiting = PLAYERS.flatMap((userId) => {
      const table = tableOf(start, userId);

      return table.mySeat === table.tribute?.whoseAsk ? [] : [table];
    });

    expect(waiting).toHaveLength(3);

    for (const table of waiting) {
      expect(actionable(table)).toBe(false);
      expect(chooseAction(table, "hard")).toBeNull();
    }
  });

  it("returns as many of the asker's own cards as the step owes", () => {
    const state = playUntil(start, (s) =>
      PLAYERS.some((userId) => tableOf(s, userId).tribute?.step === "return"),
    );

    const [giveBack] = moves(state);
    const tribute = giveBack?.table.tribute;
    const received = (tribute?.previousAttempts ?? []).filter((attempt) => attempt.hit);

    if (giveBack?.intent.kind !== "royalty.tribute_return" || tribute === undefined) {
      throw new Error(`expected a return, got ${giveBack?.intent.kind ?? "nothing"}`);
    }

    const { cards } = giveBack.intent.payload;

    expect(cards).toHaveLength(tribute?.returnsRemaining ?? -1);
    expect(cards.every((c) => held(giveBack.table.myHand ?? [], c))).toBe(true);
    expect(cards.some((c) => held(received, c))).toBe(false);
  });

  it("runs through both tributes into Game 2 with every intent accepted", () => {
    const state = playUntil(start, (s) => s.tribute === null);

    expect(state.gameNumber).toBe(2);
    expect(tableOf(state, "north").phase).toBe("playing");
  });
});
