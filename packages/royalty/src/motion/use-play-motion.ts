import { useLayoutEffect, useRef, useState } from "react";
// The rule guards React's own <ViewTransition>, which flushSync would skip. Here the browser's
// `startViewTransition` is called directly and its update must commit before it returns, so
// flushSync is what makes the new Table the transition's new snapshot.
// react-doctor-disable-next-line react-doctor/no-flush-sync
import { flushSync } from "react-dom";

import { canViewTransition, withViewTransition } from "@projects/core-ui/view-transition";

import type { Seat } from "../engine";
import { motionNames, NO_NAMES, playMotion } from "./play-motion";
import type { MotionNames, MotionPhase, PlayMotion, TableMoment } from "./play-motion";
import { moveByTransformOnly } from "./transform-only";

// The view transition type a play or a won Trick runs as; `styles.css` animates it. A won Trick
// is also tagged `royalty-trick-won`.
export const PLAY_TRANSITION = "royalty-play";

const TRICK_WON_TRANSITION = "royalty-trick-won";

// The phone's Log/Chat sheet covers the Table while it's open: nothing animates under it.
function logSheetOpen(): boolean {
  return document.querySelector('[data-log-ticker] [aria-expanded="true"]') !== null;
}

type Staged = { motion: PlayMotion; phase: MotionPhase };

export type PlayMotionView<T> = {
  // The Table to draw: `value`, or for the moment a play is staged, the one before it.
  shown: T;
  // The `view-transition-name`s to draw it with.
  names: MotionNames;
};

// Turns a play (or a Trick won) into a view transition: the played cards fly from your fan, or
// the Hand comes from the player's Seat, to the Table. The game state moves on at once; only
// the drawing of the Table waits a frame, for the browser to snapshot it with the moving parts
// named, so no input waits on the animation. Without View Transitions, under reduced motion,
// or while the Log/Chat sheet is open, `shown` is `value` straight away.
export function usePlayMotion<T>(
  value: T,
  momentOf: (value: T) => TableMoment,
  viewerSeat: Seat | null,
): PlayMotionView<T> {
  const [shown, setShown] = useState(value);

  const [staged, setStaged] = useState<Staged | null>(null);

  const latest = useRef(value);

  const drawn = useRef(value);

  // Each staged motion's id: one that a newer motion replaced doesn't clear the newer one's names.
  const run = useRef(0);

  // Decides, per new `value`, whether to draw it now or stage a motion first. It reads the DOM
  // (is the Log/Chat sheet open?) and the browser (View Transitions, reduced motion), so it runs
  // as a layout effect, before paint, rather than during render.
  // react-doctor-disable-next-line react-doctor/no-derived-state-effect
  useLayoutEffect(() => {
    latest.current = value;

    const motion =
      value !== drawn.current && canViewTransition() && !logSheetOpen()
        ? playMotion(momentOf(drawn.current), momentOf(value), viewerSeat)
        : null;

    if (motion === null) {
      drawn.current = value;
      // react-doctor-disable-next-line react-doctor/no-derived-state
      setShown(value);

      return;
    }

    run.current += 1;
    setStaged({ motion, phase: "before" });
  }, [value, momentOf, viewerSeat]);

  const phase = staged?.phase ?? null;

  const kind = staged?.motion.kind ?? null;

  useLayoutEffect(() => {
    if (phase !== "before") {
      return;
    }

    const id = run.current;

    const settle = (): void => {
      if (run.current === id) {
        setStaged(null);
      }
    };

    const update = (): void => {
      flushSync(() => {
        drawn.current = latest.current;
        setShown(latest.current);
        setStaged((s) => (s === null ? s : { ...s, phase: "after" }));
      });
    };

    const types = kind === "clear" ? [PLAY_TRANSITION, TRICK_WON_TRANSITION] : [PLAY_TRANSITION];

    // A transition another one replaced rejects `ready`; its update has still run.
    const animate = async (): Promise<void> => {
      const transition = await withViewTransition(update, types);

      if (transition !== null) {
        await moveByTransformOnly(transition);
        await transition.finished;
      }
    };

    void animate()
      .catch(() => undefined)
      .finally(settle);
  }, [phase, kind]);

  return { shown, names: staged === null ? NO_NAMES : motionNames(staged.motion, staged.phase) };
}
