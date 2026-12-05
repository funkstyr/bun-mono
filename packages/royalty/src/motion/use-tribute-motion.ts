import { useCallback } from "react";

import type { Seat } from "../engine";
import { lastTributeStep } from "../tribute/tribute-banner";
import type { TributeStep } from "../tribute/tribute-banner";
import type { ShownTribute } from "../tribute/tribute-bundle";
import { NO_TRIBUTE_NAMES, tributeNames } from "./tribute-motion";
import type { TributeNames } from "./tribute-motion";
import { PLAY_TRANSITION } from "./use-play-motion";
import { useStagedTransition } from "./use-staged-transition";

// A hit runs as a play does (`royalty-play`: named parts move on the card spring), tagged too.
const HIT_TYPES: ReadonlyArray<string> = [PLAY_TRANSITION, "royalty-tribute-hit"];

const hitTypes = (): ReadonlyArray<string> => HIT_TYPES;

export type TributeMotionView<T> = {
  // What to draw: `value`, or for the moment a hit is staged, the one before it.
  shown: T;
  names: TributeNames;
};

// Turns a Tribute hit into a view transition: the card goes from the target's Seat (or your fan)
// to the asker's. `tributeOf` reads the tribute out of `value` and must keep its identity.
export function useTributeMotion<T>(
  value: T,
  tributeOf: (value: T) => ShownTribute | null,
  viewerSeat: Seat | null,
): TributeMotionView<T> {
  const motionOf = useCallback(
    (drawn: T, next: T): TributeStep | null => {
      const step = lastTributeStep(tributeOf(drawn), tributeOf(next));

      return step?.kind === "hit" ? step : null;
    },
    [tributeOf],
  );

  const { shown, staged } = useStagedTransition(value, motionOf, hitTypes);

  return {
    shown,
    names:
      staged === null ? NO_TRIBUTE_NAMES : tributeNames(staged.motion, staged.phase, viewerSeat),
  };
}
