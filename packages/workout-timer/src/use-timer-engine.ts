import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  advancePhase,
  computeState,
  initialAnchor,
  phaseAt,
  pauseAnchor,
  resetAnchor,
  resumeAnchor,
  skipAnchor,
} from "./engine";
import type { EngineAnchor, EngineState, PhaseDescriptor } from "./engine";

export type TimerEngineCallbacks = {
  onPhaseChange?: (prev: PhaseDescriptor, next: PhaseDescriptor) => void;
  onCountdownTick?: (secondsLeft: number) => void;
  onComplete?: () => void;
};

export type TimerEngineControls = {
  start: () => void;
  pause: () => void;
  resume: () => void;
  skip: () => void;
  reset: () => void;
  stop: () => void;
};

export type TimerEngine = {
  state: EngineState;
  controls: TimerEngineControls;
};

function totalDuration(sequence: Array<PhaseDescriptor>): number {
  let total = 0;

  for (const d of sequence) {
    total += d.durationMs;
  }

  return total;
}

type RenderSnapshot = { anchor: EngineAnchor | null; now: number };

const idleSnapshot: RenderSnapshot = { anchor: null, now: 0 };

function preStartState(sequence: Array<PhaseDescriptor>): EngineState {
  const first = sequence[0];

  return {
    phaseIndex: 0,
    remainingMs: first?.durationMs ?? 0,
    totalRemainingMs: totalDuration(sequence),
    isPaused: false,
    isComplete: first?.kind === "complete",
  };
}

export function useTimerEngine(
  sequence: Array<PhaseDescriptor>,
  callbacks: TimerEngineCallbacks = {},
): TimerEngine {
  const anchorRef = useRef<EngineAnchor | null>(null);

  const callbacksRef = useRef(callbacks);

  useEffect(() => {
    callbacksRef.current = callbacks;
  }, [callbacks]);

  const lastCountdownSecondRef = useRef<number>(-1);

  // Render reads this snapshot, never the refs: refs are only touched from event handlers and the interval.
  const [snapshot, setSnapshot] = useState<RenderSnapshot>(idleSnapshot);

  const publish = useCallback((now: number) => {
    setSnapshot({ anchor: anchorRef.current, now });
  }, []);

  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const clearTickInterval = useCallback(() => {
    if (intervalRef.current !== null) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  const tick = useCallback(() => {
    const now = Date.now();
    let anchor = anchorRef.current;

    if (!anchor || phaseAt(sequence, anchor.phaseIndex).kind === "complete") {
      publish(now);

      return;
    }

    let result = computeState(sequence, anchor, now);

    let safety = 32;

    while (result.phaseEnded && safety-- > 0) {
      const prevDescriptor = phaseAt(sequence, anchor.phaseIndex);
      anchor = advancePhase(sequence, anchor, now);
      anchorRef.current = anchor;
      const nextDescriptor = phaseAt(sequence, anchor.phaseIndex);
      callbacksRef.current.onPhaseChange?.(prevDescriptor, nextDescriptor);
      lastCountdownSecondRef.current = -1;

      if (nextDescriptor.kind === "complete") {
        callbacksRef.current.onComplete?.();
        clearTickInterval();
        break;
      }

      result = computeState(sequence, anchor, now);
    }

    const currentDescriptor = phaseAt(sequence, anchor.phaseIndex);

    if (currentDescriptor.kind !== "complete") {
      const secondsLeft = Math.ceil(result.state.remainingMs / 1000);

      if (secondsLeft >= 1 && secondsLeft <= 3 && secondsLeft !== lastCountdownSecondRef.current) {
        lastCountdownSecondRef.current = secondsLeft;
        callbacksRef.current.onCountdownTick?.(secondsLeft);
      }
    }

    publish(now);
  }, [sequence, clearTickInterval, publish]);

  const ensureInterval = useCallback(() => {
    if (intervalRef.current !== null) {
      return;
    }

    intervalRef.current = setInterval(tick, 100);
  }, [tick]);

  const start = useCallback(() => {
    const now = Date.now();
    anchorRef.current = initialAnchor(sequence, now);
    lastCountdownSecondRef.current = -1;
    ensureInterval();
    publish(now);
  }, [sequence, ensureInterval, publish]);

  const stop = useCallback(() => {
    clearTickInterval();
    anchorRef.current = null;
    publish(Date.now());
  }, [clearTickInterval, publish]);

  const pause = useCallback(() => {
    const a = anchorRef.current;

    if (!a) {
      return;
    }

    if (a.pausedRemainingMs !== null) {
      return;
    }

    if (phaseAt(sequence, a.phaseIndex).kind === "complete") {
      return;
    }

    const now = Date.now();
    anchorRef.current = pauseAnchor(sequence, a, now);
    clearTickInterval();
    publish(now);
  }, [sequence, clearTickInterval, publish]);

  const resume = useCallback(() => {
    const a = anchorRef.current;

    if (!a) {
      return;
    }

    if (a.pausedRemainingMs === null) {
      return;
    }

    if (phaseAt(sequence, a.phaseIndex).kind === "complete") {
      return;
    }

    const now = Date.now();
    anchorRef.current = resumeAnchor(sequence, a, now);
    ensureInterval();
    publish(now);
  }, [sequence, ensureInterval, publish]);

  const skip = useCallback(() => {
    const a = anchorRef.current;

    if (!a) {
      return;
    }

    if (phaseAt(sequence, a.phaseIndex).kind === "complete") {
      return;
    }

    const now = Date.now();
    const prevDescriptor = phaseAt(sequence, a.phaseIndex);
    const next = skipAnchor(sequence, a, now);
    anchorRef.current = next;
    lastCountdownSecondRef.current = -1;
    const nextDescriptor = phaseAt(sequence, next.phaseIndex);
    callbacksRef.current.onPhaseChange?.(prevDescriptor, nextDescriptor);

    if (nextDescriptor.kind === "complete") {
      callbacksRef.current.onComplete?.();
      clearTickInterval();
    }

    publish(now);
  }, [sequence, clearTickInterval, publish]);

  const reset = useCallback(() => {
    const a = anchorRef.current;

    if (!a) {
      start();

      return;
    }

    const now = Date.now();
    const wasPaused = a.pausedRemainingMs !== null;
    anchorRef.current = resetAnchor(sequence, a, now);
    lastCountdownSecondRef.current = -1;

    if (wasPaused) {
      clearTickInterval();
    } else {
      ensureInterval();
    }

    publish(now);
  }, [sequence, clearTickInterval, ensureInterval, start, publish]);

  useEffect(() => {
    return () => {
      clearTickInterval();
    };
  }, [clearTickInterval]);

  const state = snapshot.anchor
    ? computeState(sequence, snapshot.anchor, snapshot.now).state
    : preStartState(sequence);

  const controls = useMemo(
    () => ({ start, pause, resume, skip, reset, stop }),
    [start, pause, resume, skip, reset, stop],
  );

  return { state, controls };
}
