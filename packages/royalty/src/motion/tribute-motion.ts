import { cardKey } from "../card/card-labels";
import type { Seat } from "../engine";
import type { TributeStep } from "../tribute/tribute-banner";
import type { MotionPhase } from "./play-motion";

// Which element carries a hit's card name (`card-<key>`) on one side of its view transition: a
// card in your fan, or a Seat's card stack in the strip.
export type TributeNames = {
  fanCard: string | null;
  seatCard: { seat: Seat; card: string } | null;
};

export const NO_TRIBUTE_NAMES: TributeNames = { fanCard: null, seatCard: null };

// A hit moves the card from the target to the asker: before, the card is named where the target
// holds it; after, where the asker does. Your own cards are your fan; anyone else's, their Seat.
export function tributeNames(
  step: TributeStep,
  phase: MotionPhase,
  viewerSeat: Seat | null,
): TributeNames {
  const seat = phase === "before" ? step.target : step.asker;
  const card = cardKey(step.card);

  return seat === viewerSeat
    ? { ...NO_TRIBUTE_NAMES, fanCard: card }
    : { ...NO_TRIBUTE_NAMES, seatCard: { seat, card } };
}
