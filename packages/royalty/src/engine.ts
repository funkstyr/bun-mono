export const BOT_PASS_MS = 250;
export const BOT_PLAY_MS = 500;
export const BOT_ASK_MS = 700;
export const BOT_RETURN_MS = 400;

// Watch's pause between a decided Game and the next: Watch shows no results sheet.
export const WATCH_BETWEEN_GAMES_MS = 1200;

// A Room's pause between a decided Game and the next deal, long enough to read the
// results sheet: its bot driver deals after it, and the sheet's countdown runs over it.
export const ROOM_BETWEEN_GAMES_MS = 6000;

export const KING_ASK_CAP = 4;
export const QUEEN_ASK_CAP = 2;
export const KING_RECEIVE_COUNT = 2;
export const QUEEN_RECEIVE_COUNT = 1;

export type Suit = "C" | "S" | "D" | "H";

export type Rank = 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | "J" | "Q" | "K" | "A" | "2";

export type Card = { rank: Rank; suit: Suit };

export type HandType = "single" | "pair" | "triple" | "bomb" | "straight" | "doubles-straight";

export type Hand = { type: HandType; cards: ReadonlyArray<Card> };

export const MIN_STRAIGHT_LENGTH = 3;
export const MIN_DOUBLES_STRAIGHT_PAIRS = 3;

export type Seat = 0 | 1 | 2 | 3;

export type PlayerState = { hand: ReadonlyArray<Card>; finishedAt: number | null };

export type TrickState = {
  top: Hand | null;
  lastPlayer: Seat | null;
  passedThisTrick: ReadonlySet<Seat>;
};

export type LogEntry =
  | { tick: number; seat: Seat; action: "play"; hand: Hand }
  | { tick: number; seat: Seat; action: "pass" };

export type GameState = {
  players: readonly [PlayerState, PlayerState, PlayerState, PlayerState];
  turn: Seat;
  trick: TrickState;
  finishingOrder: ReadonlyArray<Seat>;
  log: ReadonlyArray<LogEntry>;
};

export type Title = "king" | "queen" | "third" | "joker";

export const ALL_SEATS: ReadonlyArray<Seat> = [0, 1, 2, 3];

export const RANK_ORDER: ReadonlyArray<Rank> = [3, 4, 5, 6, 7, 8, 9, 10, "J", "Q", "K", "A", "2"];
export const SUIT_ORDER: ReadonlyArray<Suit> = ["C", "S", "D", "H"];

const RANK_INDEX: Readonly<Record<Rank, number>> = {
  3: 0,
  4: 1,
  5: 2,
  6: 3,
  7: 4,
  8: 5,
  9: 6,
  10: 7,
  J: 8,
  Q: 9,
  K: 10,
  A: 11,
  2: 12,
};

const SUIT_INDEX: Readonly<Record<Suit, number>> = { C: 0, S: 1, D: 2, H: 3 };

export function rankIndex(rank: Rank): number {
  return RANK_INDEX[rank];
}

export function suitIndex(suit: Suit): number {
  return SUIT_INDEX[suit];
}

export function compareCards(a: Card, b: Card): number {
  const r = rankIndex(a.rank) - rankIndex(b.rank);

  if (r !== 0) {
    return r;
  }

  return suitIndex(a.suit) - suitIndex(b.suit);
}

export function freshDeck(): Array<Card> {
  const deck: Array<Card> = [];

  for (const rank of RANK_ORDER) {
    for (const suit of SUIT_ORDER) {
      deck.push({ rank, suit });
    }
  }

  return deck;
}

function mulberry32(seed: number): () => number {
  let s = seed >>> 0;

  return () => {
    s = (s + 0x6d_2b_79_f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);

    return ((t ^ (t >>> 14)) >>> 0) / 0x1_00_00_00_00;
  };
}

export function shuffle(deck: ReadonlyArray<Card>, seed: number): Array<Card> {
  const rand = mulberry32(seed);
  const out = deck.slice();

  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const a = out[i];
    const b = out[j];

    if (a === undefined || b === undefined) {
      throw new Error(`shuffle index out of range: ${i}, ${j}`);
    }

    out[i] = b;
    out[j] = a;
  }

  return out;
}

function findThreeOfClubsHolder(
  hands: readonly [Array<Card>, Array<Card>, Array<Card>, Array<Card>],
): Seat {
  for (const seat of ALL_SEATS) {
    if (hands[seat].some((c) => c.rank === 3 && c.suit === "C")) {
      return seat;
    }
  }

  throw new Error("3 of clubs not found in dealt hands");
}

export function dealGame(seed: number, opener: Seat | "three-of-clubs-holder"): GameState {
  const deck = shuffle(freshDeck(), seed);
  const hands: [Array<Card>, Array<Card>, Array<Card>, Array<Card>] = [[], [], [], []];

  let dealTo: Seat = 0;

  for (const card of deck) {
    hands[dealTo].push(card);
    dealTo = nextSeat(dealTo);
  }

  for (const hand of hands) {
    hand.sort(compareCards);
  }

  const turn: Seat = opener === "three-of-clubs-holder" ? findThreeOfClubsHolder(hands) : opener;

  return {
    players: [
      { hand: hands[0], finishedAt: null },
      { hand: hands[1], finishedAt: null },
      { hand: hands[2], finishedAt: null },
      { hand: hands[3], finishedAt: null },
    ],
    turn,
    trick: { top: null, lastPlayer: null, passedThisTrick: new Set() },
    finishingOrder: [],
    log: [],
  };
}

export function classifyHand(cards: ReadonlyArray<Card>): Hand | null {
  if (cards.length === 0) {
    return null;
  }

  if (cards.length === 1) {
    return { type: "single", cards: cards.slice() };
  }

  const sameRank = classifySameRank(cards);

  if (sameRank !== null) {
    return sameRank;
  }

  const straight = classifyStraight(cards);

  if (straight !== null) {
    return straight;
  }

  return classifyDoublesStraight(cards);
}

function classifySameRank(cards: ReadonlyArray<Card>): Hand | null {
  if (cards.length < 2 || cards.length > 4) {
    return null;
  }

  const [first] = cards;

  if (first === undefined || !cards.every((c) => c.rank === first.rank)) {
    return null;
  }

  const suits = new Set(cards.map((c) => c.suit));

  if (suits.size !== cards.length) {
    return null;
  }

  const sorted = cards.toSorted(compareCards);

  if (cards.length === 2) {
    return { type: "pair", cards: sorted };
  }

  if (cards.length === 3) {
    return { type: "triple", cards: sorted };
  }

  return { type: "bomb", cards: sorted };
}

function classifyStraight(cards: ReadonlyArray<Card>): Hand | null {
  if (cards.length < MIN_STRAIGHT_LENGTH) {
    return null;
  }

  if (cards.some((c) => c.rank === "2")) {
    return null;
  }

  const sorted = cards.toSorted(compareCards);
  const [lowest] = sorted;

  if (lowest === undefined || !sorted.every((c) => c.suit === lowest.suit)) {
    return null;
  }

  const startIdx = rankIndex(lowest.rank);

  if (!sorted.every((c, i) => rankIndex(c.rank) === startIdx + i)) {
    return null;
  }

  return { type: "straight", cards: sorted };
}

function classifyDoublesStraight(cards: ReadonlyArray<Card>): Hand | null {
  const minCards = MIN_DOUBLES_STRAIGHT_PAIRS * 2;

  if (cards.length < minCards || cards.length % 2 !== 0) {
    return null;
  }

  if (cards.some((c) => c.rank === "2")) {
    return null;
  }

  const sorted = cards.toSorted(compareCards);
  const pairs = sorted.length / 2;

  const [lowest] = sorted;

  if (lowest === undefined) {
    return null;
  }

  const firstRankIdx = rankIndex(lowest.rank);

  for (let p = 0; p < pairs; p++) {
    const a = sorted[p * 2];
    const b = sorted[p * 2 + 1];

    if (a === undefined || b === undefined) {
      return null;
    }

    if (a.rank !== b.rank || a.suit === b.suit) {
      return null;
    }

    if (rankIndex(a.rank) !== firstRankIdx + p) {
      return null;
    }
  }

  return { type: "doubles-straight", cards: sorted };
}

/** Highest card of a hand. Every classified hand is non-empty and sorted ascending. */
export function topCard(hand: Hand): Card {
  const card = hand.cards.at(-1);

  if (card === undefined) {
    throw new Error(`empty ${hand.type} hand has no top card`);
  }

  return card;
}

export function beats(challenger: Hand, top: Hand): boolean {
  if (challenger.type === "bomb" && top.type !== "bomb") {
    return true;
  }

  if (challenger.type !== "bomb" && top.type === "bomb") {
    return false;
  }

  if (challenger.type !== top.type) {
    return false;
  }

  const challengerTop = topCard(challenger);
  const topTop = topCard(top);

  switch (challenger.type) {
    case "single":
    case "pair":
      return compareCards(challengerTop, topTop) > 0;
    case "triple":
    case "bomb":
      return rankIndex(challengerTop.rank) > rankIndex(topTop.rank);
    case "straight":
    case "doubles-straight":
      return (
        challenger.cards.length === top.cards.length && compareCards(challengerTop, topTop) > 0
      );
    default: {
      const unknownType: never = challenger.type;

      throw new Error(`unknown hand type: ${String(unknownType)}`);
    }
  }
}

export function enumerateLegalPlays(holding: ReadonlyArray<Card>, top: Hand | null): Array<Hand> {
  const out: Array<Hand> = [];

  const consider = (hand: Hand) => {
    if (top === null || beats(hand, top)) {
      out.push(hand);
    }
  };

  for (const c of holding) {
    consider({ type: "single", cards: [c] });
  }

  const byRank = new Map<Rank, Array<Card>>();

  for (const c of holding) {
    let arr = byRank.get(c.rank);

    if (!arr) {
      arr = [];
      byRank.set(c.rank, arr);
    }

    arr.push(c);
  }

  for (const group of byRank.values()) {
    const sorted = group.toSorted(compareCards);

    for (const [i, a] of sorted.entries()) {
      for (const b of sorted.slice(i + 1)) {
        consider({ type: "pair", cards: [a, b] });
      }
    }

    for (const [i, a] of sorted.entries()) {
      const rest = sorted.slice(i + 1);

      for (const [j, b] of rest.entries()) {
        for (const c of rest.slice(j + 1)) {
          consider({ type: "triple", cards: [a, b, c] });
        }
      }
    }

    if (sorted.length === 4) {
      consider({ type: "bomb", cards: sorted });
    }
  }

  const byRankIdx: Array<Array<Card>> = Array.from({ length: 12 }, () => []);

  for (const c of holding) {
    const idx = rankIndex(c.rank);

    byRankIdx[idx]?.push(c);
  }

  for (const group of byRankIdx) {
    group.sort(compareCards);
  }

  for (let start = 0; start <= 12 - MIN_STRAIGHT_LENGTH; start++) {
    let maxLen = 0;

    for (let i = start; i < 12; i++) {
      if ((byRankIdx[i]?.length ?? 0) === 0) {
        break;
      }

      maxLen++;
    }

    if (maxLen < MIN_STRAIGHT_LENGTH) {
      continue;
    }

    for (let len = MIN_STRAIGHT_LENGTH; len <= maxLen; len++) {
      const groups = byRankIdx.slice(start, start + len);

      for (const combo of enumerateStraightCombinations(groups)) {
        if (combo.every((c) => c.suit === combo[0]?.suit)) {
          consider({ type: "straight", cards: combo });
        }
      }
    }
  }

  for (let start = 0; start <= 12 - MIN_DOUBLES_STRAIGHT_PAIRS; start++) {
    let maxPairs = 0;

    for (let i = start; i < 12; i++) {
      if ((byRankIdx[i]?.length ?? 0) < 2) {
        break;
      }

      maxPairs++;
    }

    if (maxPairs < MIN_DOUBLES_STRAIGHT_PAIRS) {
      continue;
    }

    for (let pairs = MIN_DOUBLES_STRAIGHT_PAIRS; pairs <= maxPairs; pairs++) {
      const groups = byRankIdx.slice(start, start + pairs);

      for (const combo of enumerateDoublesStraightCombinations(groups)) {
        consider({ type: "doubles-straight", cards: combo });
      }
    }
  }

  return out;
}

function enumerateStraightCombinations(rankGroups: ReadonlyArray<Array<Card>>): Array<Array<Card>> {
  const [first, ...rest] = rankGroups;

  if (first === undefined) {
    return [[]];
  }

  const subs = enumerateStraightCombinations(rest);
  const out: Array<Array<Card>> = [];

  for (const c of first) {
    for (const sub of subs) {
      out.push([c, ...sub]);
    }
  }

  return out;
}

function enumerateDoublesStraightCombinations(
  rankGroups: ReadonlyArray<Array<Card>>,
): Array<Array<Card>> {
  const [first, ...rest] = rankGroups;

  if (first === undefined) {
    return [[]];
  }

  const subs = enumerateDoublesStraightCombinations(rest);
  const out: Array<Array<Card>> = [];

  for (const [i, a] of first.entries()) {
    for (const b of first.slice(i + 1)) {
      for (const sub of subs) {
        out.push([a, b, ...sub]);
      }
    }
  }

  return out;
}

function sameCard(a: Card, b: Card): boolean {
  return a.rank === b.rank && a.suit === b.suit;
}

const NEXT_SEAT: Readonly<Record<Seat, Seat>> = { 0: 1, 1: 2, 2: 3, 3: 0 };

function nextSeat(seat: Seat): Seat {
  return NEXT_SEAT[seat];
}

function nextActiveSeat(state: GameState, from: Seat): Seat {
  let s = from;

  for (let i = 0; i < 4; i++) {
    s = nextSeat(s);

    if (state.players[s].finishedAt === null) {
      return s;
    }
  }

  return from;
}

export function gameIsOver(state: GameState): boolean {
  return state.finishingOrder.length >= 3;
}

const FINISH_TITLES: ReadonlyArray<Title> = ["king", "queen", "third"];

export function finalTitles(state: GameState): Record<Seat, Title> | null {
  if (!gameIsOver(state)) {
    return null;
  }

  const titleOf = (seat: Seat): Title =>
    FINISH_TITLES[state.finishingOrder.indexOf(seat)] ?? "joker";

  return { 0: titleOf(0), 1: titleOf(1), 2: titleOf(2), 3: titleOf(3) };
}

export type PlayAction = { kind: "play"; hand: Hand };

export type PassAction = { kind: "pass" };

export type Action = PlayAction | PassAction;

export function applyPlay(state: GameState, seat: Seat, action: Action): GameState {
  if (gameIsOver(state)) {
    return state;
  }

  if (seat !== state.turn) {
    return state;
  }

  if (state.players[seat].finishedAt !== null) {
    return state;
  }

  if (state.trick.passedThisTrick.has(seat)) {
    return state;
  }

  if (action.kind === "pass") {
    if (state.trick.top === null) {
      return state;
    }

    const newPassed = new Set(state.trick.passedThisTrick);
    newPassed.add(seat);

    const passLog: ReadonlyArray<LogEntry> = [
      ...state.log,
      { tick: state.log.length, seat, action: "pass" },
    ];

    const nextActor = findNextResponder(state, seat, newPassed, state.trick.lastPlayer);

    if (nextActor === null) {
      return closeTrick({ ...state, log: passLog }, state.trick.lastPlayer ?? seat);
    }

    return {
      ...state,
      turn: nextActor,
      trick: { ...state.trick, passedThisTrick: newPassed },
      log: passLog,
    };
  }

  // The declared type is never trusted: the cards are classified again, so a
  // mislabelled hand (a "bomb" of one card, a "pair" of different ranks) or a
  // hand repeating a card can't reach the table from any caller.
  const hand = classifyHand(action.hand.cards);

  if (hand === null || hand.type !== action.hand.type) {
    return state;
  }

  const player = state.players[seat];
  const playedCards = hand.cards;

  for (const card of playedCards) {
    if (!player.hand.some((c) => sameCard(c, card))) {
      return state;
    }
  }

  if (state.trick.top !== null && !beats(hand, state.trick.top)) {
    return state;
  }

  const remaining = player.hand.filter((c) => !playedCards.some((p) => sameCard(p, c)));
  const wentOut = remaining.length === 0;

  const players: [PlayerState, PlayerState, PlayerState, PlayerState] = [...state.players];
  players[seat] = {
    hand: remaining,
    finishedAt: wentOut ? state.finishingOrder.length : player.finishedAt,
  };

  const finishingOrder = wentOut ? [...state.finishingOrder, seat] : state.finishingOrder;

  const afterPlay: GameState = {
    players,
    turn: seat,
    trick: {
      top: hand,
      lastPlayer: seat,
      passedThisTrick: state.trick.passedThisTrick,
    },
    finishingOrder,
    log: [...state.log, { tick: state.log.length, seat, action: "play", hand }],
  };

  const nextActor = findNextResponder(afterPlay, seat, afterPlay.trick.passedThisTrick, seat);

  if (nextActor === null) {
    return closeTrick(afterPlay, seat);
  }

  return { ...afterPlay, turn: nextActor };
}

function findNextResponder(
  state: GameState,
  fromSeat: Seat,
  passed: ReadonlySet<Seat>,
  excludeSeat: Seat | null,
): Seat | null {
  let s = fromSeat;

  for (let i = 0; i < 4; i++) {
    s = nextSeat(s);

    if (s === excludeSeat) {
      continue;
    }

    if (state.players[s].finishedAt !== null) {
      continue;
    }

    if (passed.has(s)) {
      continue;
    }

    return s;
  }

  return null;
}

function closeTrick(state: GameState, leadFallback: Seat): GameState {
  const lastPlayer = state.trick.lastPlayer;

  const lead =
    lastPlayer !== null && state.players[lastPlayer].finishedAt === null
      ? lastPlayer
      : nextActiveSeat(state, lastPlayer ?? leadFallback);

  return {
    ...state,
    turn: lead,
    trick: { top: null, lastPlayer: null, passedThisTrick: new Set() },
  };
}

export type TributeState = {
  asker: Seat;
  target: Seat;
  cardsToReceive: number;
  capRemaining: number;
  received: ReadonlyArray<Card>;
  missed: ReadonlyArray<Card>;
  returned: ReadonlyArray<Card>;
  phase: "ask" | "return";
  returnsRemaining: number;
};

function seatByTitle(titles: Record<Seat, Title>, title: Title): Seat {
  for (const seat of ALL_SEATS) {
    if (titles[seat] === title) {
      return seat;
    }
  }

  throw new Error(`no seat with title ${title}`);
}

export function startKingTribute(prevGame: GameState): TributeState {
  const titles = finalTitles(prevGame);

  if (titles === null) {
    throw new Error("startKingTribute called on unfinished game");
  }

  return {
    asker: seatByTitle(titles, "king"),
    target: seatByTitle(titles, "joker"),
    cardsToReceive: KING_RECEIVE_COUNT,
    capRemaining: KING_ASK_CAP,
    received: [],
    missed: [],
    returned: [],
    phase: "ask",
    returnsRemaining: KING_RECEIVE_COUNT,
  };
}

export function startQueenTribute(prevGame: GameState): TributeState {
  const titles = finalTitles(prevGame);

  if (titles === null) {
    throw new Error("startQueenTribute called on unfinished game");
  }

  return {
    asker: seatByTitle(titles, "queen"),
    target: seatByTitle(titles, "third"),
    cardsToReceive: QUEEN_RECEIVE_COUNT,
    capRemaining: QUEEN_ASK_CAP,
    received: [],
    missed: [],
    returned: [],
    phase: "ask",
    returnsRemaining: QUEEN_RECEIVE_COUNT,
  };
}

export function tributeAskDone(state: TributeState): boolean {
  return (
    state.phase === "return" ||
    state.capRemaining === 0 ||
    state.received.length === state.cardsToReceive
  );
}

export function tributeComplete(state: TributeState): boolean {
  return state.phase === "return" && state.returnsRemaining === 0;
}

export type AskResult = { state: TributeState; hit: boolean };

export function askCard(
  state: TributeState,
  card: Card,
  targetHand: ReadonlyArray<Card>,
): AskResult {
  if (state.phase !== "ask") {
    return { state, hit: false };
  }

  if (state.capRemaining === 0) {
    return { state, hit: false };
  }

  if (state.received.length === state.cardsToReceive) {
    return { state, hit: false };
  }

  const has = targetHand.some((c) => sameCard(c, card));
  const capRemaining = state.capRemaining - 1;
  const received = has ? [...state.received, card] : state.received;
  const missed = has ? state.missed : [...state.missed, card];
  const askDone = received.length === state.cardsToReceive || capRemaining === 0;
  const phase: TributeState["phase"] = askDone ? "return" : "ask";
  const returnsRemaining = askDone ? received.length : state.returnsRemaining;

  return {
    state: { ...state, capRemaining, received, missed, phase, returnsRemaining },
    hit: has,
  };
}

export function returnCards(state: TributeState, cards: ReadonlyArray<Card>): TributeState {
  if (state.phase !== "return") {
    return state;
  }

  if (state.returnsRemaining === 0) {
    return state;
  }

  if (cards.length !== state.returnsRemaining) {
    return state;
  }

  return {
    ...state,
    returned: [...state.returned, ...cards],
    returnsRemaining: 0,
  };
}

export function freshDealFor(prevGame: GameState, seed: number): GameState {
  const titles = finalTitles(prevGame);

  if (titles === null) {
    throw new Error("freshDealFor called on unfinished game");
  }

  return dealGame(seed, seatByTitle(titles, "king"));
}

export function finalizeTribute(
  prevGame: GameState,
  kingTribute: TributeState,
  queenTribute: TributeState,
  seed: number,
): GameState {
  const titles = finalTitles(prevGame);

  if (titles === null) {
    throw new Error("finalizeTribute called on unfinished game");
  }

  const kingSeat = seatByTitle(titles, "king");
  const queenSeat = seatByTitle(titles, "queen");
  const thirdSeat = seatByTitle(titles, "third");
  const jokerSeat = seatByTitle(titles, "joker");

  const fresh = dealGame(seed, kingSeat);

  const hands: [Array<Card>, Array<Card>, Array<Card>, Array<Card>] = [
    [...fresh.players[0].hand],
    [...fresh.players[1].hand],
    [...fresh.players[2].hand],
    [...fresh.players[3].hand],
  ];

  const moveCard = (c: Card, fromSeat: Seat, toSeat: Seat) => {
    const i = hands[fromSeat].findIndex((h) => sameCard(h, c));

    if (i !== -1) {
      hands[fromSeat].splice(i, 1);
      hands[toSeat].push(c);

      return;
    }

    for (const s of ALL_SEATS) {
      if (s === toSeat) {
        continue;
      }

      const j = hands[s].findIndex((h) => sameCard(h, c));

      if (j !== -1) {
        hands[s].splice(j, 1);
        hands[toSeat].push(c);

        return;
      }
    }
  };

  for (const c of kingTribute.received) {
    moveCard(c, jokerSeat, kingSeat);
  }

  for (const c of kingTribute.returned) {
    moveCard(c, kingSeat, jokerSeat);
  }

  for (const c of queenTribute.received) {
    moveCard(c, thirdSeat, queenSeat);
  }

  for (const c of queenTribute.returned) {
    moveCard(c, queenSeat, thirdSeat);
  }

  for (const hand of hands) {
    hand.sort(compareCards);
  }

  return {
    players: [
      { hand: hands[0], finishedAt: null },
      { hand: hands[1], finishedAt: null },
      { hand: hands[2], finishedAt: null },
      { hand: hands[3], finishedAt: null },
    ],
    turn: kingSeat,
    trick: { top: null, lastPlayer: null, passedThisTrick: new Set() },
    finishingOrder: [],
    log: [],
  };
}
