import type { Card, GameState, Hand, Seat, TributeState } from "../engine";

export const STRATEGY_NAMES = ["easy", "hard"] as const;

export type StrategyName = (typeof STRATEGY_NAMES)[number];

export type BotAction =
  | { kind: "play"; hand: Hand }
  | { kind: "pass" }
  | { kind: "ask"; card: Card }
  | { kind: "return"; cards: ReadonlyArray<Card> };

export type Strategy = {
  decidePlay: (state: GameState, seat: Seat) => BotAction;
  decideTributeAsk: (state: TributeState, askerHand: ReadonlyArray<Card>) => BotAction;
  decideTributeReturn: (state: TributeState, giverHand: ReadonlyArray<Card>) => BotAction;
};
