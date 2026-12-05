import { useCallback } from "react";

import type { Seat } from "../engine";
import { motionNames, NO_NAMES, playMotion } from "./play-motion";
import type { MotionNames, PlayMotion, TableMoment } from "./play-motion";
import { useStagedTransition } from "./use-staged-transition";

// The view transition type a play or a won Trick runs as; `styles.css` animates it. A won Trick
// is also tagged `royalty-trick-won`.
export const PLAY_TRANSITION = "royalty-play";

const TRICK_WON_TRANSITION = "royalty-trick-won";

function playTypes(motion: PlayMotion): ReadonlyArray<string> {
  return motion.kind === "clear" ? [PLAY_TRANSITION, TRICK_WON_TRANSITION] : [PLAY_TRANSITION];
}

export type PlayMotionView<T> = {
  // The Table to draw: `value`, or for the moment a play is staged, the one before it.
  shown: T;
  // The `view-transition-name`s to draw it with.
  names: MotionNames;
};

// Turns a play (or a Trick won) into a view transition: the played cards fly from your fan, or
// the Hand comes from the player's Seat, to the Table (`useStagedTransition` draws the Table a
// frame late, so nothing waits on it).
export function usePlayMotion<T>(
  value: T,
  momentOf: (value: T) => TableMoment,
  viewerSeat: Seat | null,
): PlayMotionView<T> {
  const motionOf = useCallback(
    (drawn: T, next: T) => playMotion(momentOf(drawn), momentOf(next), viewerSeat),
    [momentOf, viewerSeat],
  );

  const { shown, staged } = useStagedTransition(value, motionOf, playTypes);

  return { shown, names: staged === null ? NO_NAMES : motionNames(staged.motion, staged.phase) };
}
