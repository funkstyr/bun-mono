import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAutoAnimate } from "@formkit/auto-animate/react";

import { Confetti } from "@bun-mono/core-ui/confetti";

import { isMuted, playFanfare, playPhaseChange, playTick, setMuted } from "../audio";
import { buildPhaseSequence, phaseAt } from "../engine";
import type { PhaseDescriptor } from "../engine";
import { useTimerEngine } from "../use-timer-engine";
import { useWakeLock } from "../use-wake-lock";
import { ActiveView } from "./active-view";
import { CompleteView } from "./complete-view";
import { computePositional, rootStyle } from "./phase-helpers";
import type { RunnerViewProps } from "./phase-helpers";

export type { RunnerViewProps } from "./phase-helpers";

const swapAnimation = { duration: 200, easing: "ease-out" } as const;

function useRunnerSequence(props: RunnerViewProps): Array<PhaseDescriptor> {
  const set = props.kind === "set" ? props.set : null;
  const workout = props.kind === "workout" ? props.workout : null;
  const resolvedSets = props.kind === "workout" ? props.resolvedSets : null;

  return useMemo(() => {
    if (workout && resolvedSets) {
      return buildPhaseSequence({ kind: "workout", workout, sets: resolvedSets });
    }

    return set ? buildPhaseSequence({ kind: "set", set }) : [];
  }, [set, workout, resolvedSets]);
}

function useMuted(): [boolean, (muted: boolean) => void] {
  const [muted, setMutedState] = useState<boolean>(isMuted);

  const changeMuted = useCallback((next: boolean) => {
    setMuted(next);
    setMutedState(next);
  }, []);

  return [muted, changeMuted];
}

function completeHeadingFor(props: RunnerViewProps): string {
  if (props.kind === "set") {
    return props.set.name;
  }

  const { workout } = props;

  return `${workout.name} · ${workout.slots.length} sets × ${workout.repeats} passes`;
}

export function RunnerView(props: RunnerViewProps) {
  const { kind, onNavigate } = props;
  const sequence = useRunnerSequence(props);
  const [muted, changeMuted] = useMuted();

  const totalMs = useMemo(
    () => sequence.reduce((sum, phase) => sum + phase.durationMs, 0),
    [sequence],
  );

  const workoutStartedAtRef = useRef<number>(0);

  const [elapsedMs, setElapsedMs] = useState<number | null>(null);

  const engine = useTimerEngine(sequence, {
    onCountdownTick: playTick,
    onPhaseChange: (_prev, next) => {
      if (next.kind === "complete") {
        return;
      }

      playPhaseChange();
    },
    onComplete: () => {
      playFanfare();
      setElapsedMs(Date.now() - workoutStartedAtRef.current);
    },
  });

  const { state, controls } = engine;
  const { start, stop } = controls;

  useWakeLock(!state.isComplete);

  const goHome = useCallback(() => {
    onNavigate({ view: "list", kind, id: null });
  }, [onNavigate, kind]);

  // Mount starts the run; elapsedMs is already null, so only the Repeat handler needs to clear it.
  useEffect(() => {
    workoutStartedAtRef.current = Date.now();
    start();

    return stop;
  }, [start, stop]);

  const repeatWorkout = useCallback(() => {
    workoutStartedAtRef.current = Date.now();
    setElapsedMs(null);
    start();
  }, [start]);

  const [swapParent] = useAutoAnimate<HTMLDivElement>(swapAnimation);

  const descriptor = phaseAt(sequence, state.phaseIndex);

  return (
    <div ref={swapParent} className="bg-background fixed inset-0 z-50" style={rootStyle}>
      {state.isComplete ? (
        <>
          <CompleteView
            key="complete"
            elapsedMs={elapsedMs ?? 0}
            heading={completeHeadingFor(props)}
            onRepeat={repeatWorkout}
            onDone={goHome}
          />

          <Confetti />
        </>
      ) : (
        <ActiveView
          key="runner"
          state={state}
          descriptor={descriptor}
          positional={computePositional(props, descriptor)}
          controls={controls}
          totalMs={totalMs}
          muted={muted}
          onMutedChange={changeMuted}
          onCancel={goHome}
        />
      )}
    </div>
  );
}
