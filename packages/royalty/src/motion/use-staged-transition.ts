import { useLayoutEffect, useRef, useState } from "react";
// The rule guards React's own <ViewTransition>, which flushSync would skip. Here the browser's
// `startViewTransition` is called directly and its update must commit before it returns, so
// flushSync is what makes the new Table the transition's new snapshot.
// react-doctor-disable-next-line react-doctor/no-flush-sync
import { flushSync } from "react-dom";

import { canViewTransition, withViewTransition } from "@projects/core-ui/view-transition";

import type { MotionPhase } from "./play-motion";
import { moveByTransformOnly } from "./transform-only";

// The phone's Log/Chat sheet covers the Table while it's open: nothing animates under it.
function logSheetOpen(): boolean {
  return document.querySelector('[data-log-ticker] [aria-expanded="true"]') !== null;
}

// A motion being run: `before` while the old drawing is snapshotted, `after` once the new one is.
type Staged<M> = { motion: M; phase: MotionPhase };

export type StagedView<T, M> = {
  // What to draw: `value`, or for the moment a motion is staged, the one before it.
  shown: T;
  // The motion running, if any, so the caller names what moves on each side of it.
  staged: Staged<M> | null;
};

// Turns a change worth animating into a view transition of `typesOf(motion)`. The state moves on
// at once; only the drawing waits a frame, for the browser to snapshot it with the moving parts
// named, so no input waits on the animation. Without View Transitions, under reduced motion, or
// while the Log/Chat sheet is open, `shown` is `value` straight away. `motionOf` (the change from
// what's drawn to `value`, or null for none) must keep its identity between renders.
export function useStagedTransition<T, M>(
  value: T,
  motionOf: (drawn: T, next: T) => M | null,
  typesOf: (motion: M) => ReadonlyArray<string>,
): StagedView<T, M> {
  const [shown, setShown] = useState(value);

  const [staged, setStaged] = useState<Staged<M> | null>(null);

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
        ? motionOf(drawn.current, value)
        : null;

    if (motion === null) {
      drawn.current = value;
      // react-doctor-disable-next-line react-doctor/no-derived-state
      setShown(value);

      return;
    }

    run.current += 1;
    setStaged({ motion, phase: "before" });
  }, [value, motionOf]);

  const phase = staged?.phase ?? null;

  const types = staged === null ? "" : typesOf(staged.motion).join(" ");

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

    // A transition another one replaced rejects `ready`; its update has still run.
    const animate = async (): Promise<void> => {
      const transition = await withViewTransition(update, types.split(" "));

      if (transition !== null) {
        await moveByTransformOnly(transition);
        await transition.finished;
      }
    };

    void animate()
      .catch(() => undefined)
      .finally(settle);
  }, [phase, types]);

  return { shown, staged };
}
