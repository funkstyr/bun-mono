import { useMemo } from "react";
import { useAutoAnimate } from "@formkit/auto-animate/react";
import {
  PauseIcon,
  PlayIcon,
  RotateCcwIcon,
  SkipForwardIcon,
  Volume2Icon,
  VolumeXIcon,
  XIcon,
} from "lucide-react";

import { Button } from "@bun-mono/core-ui/button";

import { CountdownRing } from "../countdown-ring";
import type { EngineState, PhaseDescriptor } from "../engine";
import { formatMmSs } from "../format";
import type { TimerEngineControls } from "../use-timer-engine";
import {
  pauseButtonStyle,
  pausedLabelStyle,
  pauseIconStyle,
  phaseColor,
  phaseLabel,
  phaseLabelStyle,
  remainingTimeStyle,
  rhythmGapStyle,
  roundIndicatorStyle,
  sideButtonStyle,
  sideIconStyle,
  subLineStyle,
  totalLineStyle,
} from "./phase-helpers";
import type { PositionalLines } from "./phase-helpers";

const animationOptions = { duration: 200, easing: "ease-out" } as const;

export type ActiveViewProps = {
  state: EngineState;
  descriptor: PhaseDescriptor;
  positional: PositionalLines;
  controls: TimerEngineControls;
  muted: boolean;
  onToggleMuted: () => void;
  onCancel: () => void;
};

export function ActiveView({
  state,
  descriptor,
  positional,
  controls,
  muted,
  onToggleMuted,
  onCancel,
}: ActiveViewProps) {
  const totalSeconds = Math.ceil(state.totalRemainingMs / 1000);

  return (
    <div className="absolute inset-0 flex flex-col">
      <div className="flex items-center justify-between px-4 py-3">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Cancel workout"
          onClick={onCancel}
        >
          <XIcon />
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={muted ? "Unmute sounds" : "Mute sounds"}
          aria-pressed={muted}
          onClick={onToggleMuted}
        >
          {muted ? <VolumeXIcon /> : <Volume2Icon />}
        </Button>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center px-4" style={rhythmGapStyle}>
        <PhaseHeading phaseIndex={state.phaseIndex} descriptor={descriptor} />

        <PhaseClock state={state} descriptor={descriptor} />

        <PositionalLine phaseIndex={state.phaseIndex} positional={positional} />

        <TransportControls isPaused={state.isPaused} controls={controls} />
      </div>

      <div className="text-muted-foreground px-4 py-6 text-center" style={totalLineStyle}>
        Total: {formatMmSs(totalSeconds)} left
      </div>
    </div>
  );
}

function PhaseHeading({
  phaseIndex,
  descriptor,
}: {
  phaseIndex: number;
  descriptor: PhaseDescriptor;
}) {
  const [labelParent] = useAutoAnimate<HTMLDivElement>(animationOptions);

  const style = useMemo(
    () => ({ ...phaseLabelStyle, color: phaseColor(descriptor.kind) }),
    [descriptor.kind],
  );

  return (
    <div ref={labelParent}>
      <div key={phaseIndex} className="font-semibold tracking-wide uppercase" style={style}>
        {phaseLabel(descriptor.kind)}
      </div>
    </div>
  );
}

function PhaseClock({ state, descriptor }: { state: EngineState; descriptor: PhaseDescriptor }) {
  const [pausedParent] = useAutoAnimate<HTMLDivElement>(animationOptions);

  return (
    <div
      className={
        state.isPaused
          ? "relative opacity-60 transition-opacity duration-200"
          : "relative transition-opacity duration-200"
      }
    >
      <CountdownRing
        phase={descriptor.kind}
        phaseDurationMs={descriptor.durationMs}
        remainingMs={state.remainingMs}
        phaseKey={state.phaseIndex}
      >
        <div ref={pausedParent} className="flex flex-col items-center gap-1">
          <div className="font-bold tabular-nums" style={remainingTimeStyle}>
            {formatMmSs(state.remainingMs / 1000)}
          </div>

          {state.isPaused ? (
            <div
              className="text-muted-foreground font-semibold tracking-widest uppercase"
              style={pausedLabelStyle}
            >
              Paused
            </div>
          ) : null}
        </div>
      </CountdownRing>
    </div>
  );
}

function PositionalLine({
  phaseIndex,
  positional,
}: {
  phaseIndex: number;
  positional: PositionalLines;
}) {
  const [positionalParent] = useAutoAnimate<HTMLDivElement>(animationOptions);

  return (
    <div ref={positionalParent}>
      <div key={phaseIndex} className="flex flex-col items-center">
        <div className="text-muted-foreground" style={roundIndicatorStyle}>
          {positional.upper}
        </div>

        {positional.lower ? (
          <div className="text-muted-foreground" style={subLineStyle}>
            {positional.lower}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function TransportControls({
  isPaused,
  controls,
}: {
  isPaused: boolean;
  controls: TimerEngineControls;
}) {
  return (
    <div className="flex items-center" style={rhythmGapStyle}>
      <Button
        type="button"
        variant="outline"
        size="lg"
        aria-label="Reset workout"
        onClick={controls.reset}
        style={sideButtonStyle}
      >
        <RotateCcwIcon style={sideIconStyle} />
      </Button>

      <Button
        type="button"
        size="lg"
        className="rounded-full"
        aria-label={isPaused ? "Resume workout" : "Pause workout"}
        onClick={isPaused ? controls.resume : controls.pause}
        style={pauseButtonStyle}
      >
        {isPaused ? <PlayIcon style={pauseIconStyle} /> : <PauseIcon style={pauseIconStyle} />}
      </Button>

      <Button
        type="button"
        variant="outline"
        size="lg"
        aria-label="Skip phase"
        onClick={controls.skip}
        style={sideButtonStyle}
      >
        <SkipForwardIcon style={sideIconStyle} />
      </Button>
    </div>
  );
}
