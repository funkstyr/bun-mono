import { ALL_SEATS, KING_RECEIVE_COUNT, QUEEN_RECEIVE_COUNT } from "../engine";
import type { Seat, Title } from "../engine";
import { SEAT_NAME, TITLE_LABEL } from "../seat/seat-utils";
import type { TributeRole } from "../tribute/tribute-bundle";

// The results sheet at the end of a Game, as pure data: who finished where, what it means
// for the next Tribute, and how the viewer's own finish is celebrated. Solo and Rooms both
// draw from these, so a Seat (`viewer`) is null only for a Spectator.

const PLACES: ReadonlyArray<Title> = ["king", "queen", "third", "joker"];

export type ResultRow = { seat: Seat; title: Title; you: boolean };

// Every Seat in finishing order, King first, the viewer's own row marked.
export function resultRows(
  titles: Readonly<Record<Seat, Title>>,
  viewer: Seat | null,
): ReadonlyArray<ResultRow> {
  return PLACES.map((title) => {
    const seat = seatWith(titles, title);

    return { seat, title, you: seat === viewer };
  });
}

export type TributeAsk = { role: TributeRole; asker: Seat; target: Seat; cards: number };

// The next Game's two asks: the King asks the Joker, then the Queen asks the 3rd.
export function nextTributeAsks(
  titles: Readonly<Record<Seat, Title>>,
): readonly [TributeAsk, TributeAsk] {
  return [
    {
      role: "king",
      asker: seatWith(titles, "king"),
      target: seatWith(titles, "joker"),
      cards: KING_RECEIVE_COUNT,
    },
    {
      role: "queen",
      asker: seatWith(titles, "queen"),
      target: seatWith(titles, "third"),
      cards: QUEEN_RECEIVE_COUNT,
    },
  ];
}

// What the finish means for the next Tribute, from where the viewer sits: the ask they make
// or answer, or both asks for a Spectator.
export function nextTributeLine(
  titles: Readonly<Record<Seat, Title>>,
  viewer: Seat | null,
): string {
  const asks = nextTributeAsks(titles);
  const mine = asks.find((ask) => ask.asker === viewer || ask.target === viewer);

  if (mine === undefined) {
    return `Next game: ${asks.map((ask) => askText(ask, titles, null)).join(", and ")}`;
  }

  return `Next game: ${askText(mine, titles, viewer)}`;
}

function askText(ask: TributeAsk, titles: Readonly<Record<Seat, Title>>, viewer: Seat | null) {
  const cards = ask.cards === 1 ? "a card" : `${ask.cards} cards`;

  if (ask.asker === viewer) {
    return `you ask ${seatWithTitle(ask.target, titles)} for ${cards}`;
  }

  if (ask.target === viewer) {
    return `${seatWithTitle(ask.asker, titles)} asks you for ${cards}`;
  }

  return `${seatWithTitle(ask.asker, titles)} asks ${seatWithTitle(ask.target, titles)} for ${cards}`;
}

function seatWithTitle(seat: Seat, titles: Readonly<Record<Seat, Title>>): string {
  return `${SEAT_NAME[seat]} (${TITLE_LABEL[titles[seat]]})`;
}

function seatWith(titles: Readonly<Record<Seat, Title>>, title: Title): Seat {
  const seat = ALL_SEATS.find((s) => titles[s] === title);

  if (seat === undefined) {
    throw new Error(`no Seat finished ${title}`);
  }

  return seat;
}

// How a finish is celebrated: confetti for the King, a smaller sparkle for the Queen, a calm
// line for 3rd and Joker, and nothing for a Spectator (`null`), whose results aren't about them.
export type Celebration = "confetti" | "sparkle" | "calm" | "none";

export function celebrationFor(title: Title | null): Celebration {
  if (title === null) {
    return "none";
  }

  if (title === "king") {
    return "confetti";
  }

  return title === "queen" ? "sparkle" : "calm";
}

const CELEBRATION_LINE: Record<Title, string> = {
  king: "You're King!",
  queen: "Queen. Nicely done!",
  third: "You finished 3rd. On to the next one.",
  joker: "Joker — better luck next round",
};

// The line under the results for the viewer's own finish; none for a Spectator.
export function celebrationLine(title: Title | null): string | null {
  return title === null ? null : CELEBRATION_LINE[title];
}

// How far a Room is through its wait for the next deal, 0 to 100.
export function countdownPercent(startedAt: number, now: number, totalMs: number): number {
  const elapsed = Math.min(Math.max(now - startedAt, 0), totalMs);

  return Math.round((elapsed / totalMs) * 100);
}
