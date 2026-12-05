import type { HandType, Rank } from "../engine";

// Hard Strategy tuning knobs, read by the play and tribute scorers.
export const HIGH_SINGLE_PASS_THRESHOLD: Rank = "K";
export const STRATEGIC_PASS_MIN_HAND_SIZE: number = 8;
export const ENDGAME_HAND_SIZE: number = 1;
export const MID_RANK_RETURN_BAND: readonly [Rank, Rank] = [8, "J"];

export const COMBO_BREAK_COST: Record<HandType, number> = {
  single: 0,
  pair: 30,
  triple: 100,
  bomb: 1_000_000,
  straight: 50,
  "doubles-straight": 80,
};

export const LOW_PAIR_BREAK_FACTOR: number = 0.2;
export const HIGH_PAIR_BREAK_FACTOR: number = 3.0;
