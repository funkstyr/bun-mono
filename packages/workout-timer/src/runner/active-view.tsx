import { useCallback, useMemo } from "react";
import type { ReactNode } from "react";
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

import { Button } from "@projects/core-ui/button";
import { Progress } from "@projects/core-ui/progress";
import { Toggle } from "@projects/core-ui/toggle";

import { CountdownRing } from "../countdown-ring";
import type { EngineState, PhaseDescriptor } from "../engine";
import { formatMmSs } from "../format";
import type { TimerEngineControls } from "../use-timer-engine";
import {
  pauseButtonStyle,
  controlSlotStyle,
  pausedLabelStyle,
  pauseIconStyle,
  phaseColor,
  phaseLabel,
  phaseLabelStyle,
  phaseSummary,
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
  totalMs: number;
  controls: TimerEngineControls;
  muted: boolean;
  onMutedChange: (muted: boolean) => void;
  onCancel: () => void;
};

const remainingLabel = (remainingMs: number): string =>
  `${formatMmSs(Math.ceil(remainingMs / 1000))} left`;

export function ActiveView({
  state,
  descriptor,
  positional,
  totalMs,
  controls,
  muted,
  onMutedChange,
  onCancel,
}: ActiveViewProps) {
  const getTotalLabel = useCallback(
    () => remainingLabel(state.totalRemainingMs),
    [state.totalRemainingMs],
  );

  return (
    <div className="absolute inset-0 flex flex-col">
      <div className="flex items-center justify-between px-4 py-3">
        <Button variant="ghost" size="icon" aria-label="Cancel workout" onClick={onCancel}>
          <XIcon aria-hidden="true" />
        </Button>

        <Toggle aria-label="Mute sounds" pressed={muted} onPressedChange={onMutedChange}>
          {muted ? <VolumeXIcon aria-hidden="true" /> : <Volume2Icon aria-hidden="true" />}
        </Toggle>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center px-4" style={rhythmGapStyle}>
        <PhaseHeading phaseIndex={state.phaseIndex} descriptor={descriptor} />

        <PhaseClock state={state} descriptor={descriptor} positional={positional} />

        <PositionalLine phaseIndex={state.phaseIndex} positional={positional} />

        <TransportControls isPaused={state.isPaused} controls={controls} />
      </div>

      <Progress
        aria-label="Whole workout"
        value={Math.round((totalMs - state.totalRemainingMs) / 1000)}
        max={Math.round(totalMs / 1000)}
        getValueLabel={getTotalLabel}
        className="text-muted-foreground px-4 py-6 text-center"
        style={totalLineStyle}
      >
        Total: {remainingLabel(state.totalRemainingMs)}
      </Progress>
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

// The ring is the phase's progress bar: an agent or screen reader gets the phase, the round
// and the time left from it instead of from the drawing.
function PhaseClock({
  state,
  descriptor,
  positional,
}: {
  state: EngineState;
  descriptor: PhaseDescriptor;
  positional: PositionalLines;
}) {
  const [pausedParent] = useAutoAnimate<HTMLDivElement>(animationOptions);

  const getValueLabel = useCallback(
    () => `${remainingLabel(state.remainingMs)}${state.isPaused ? ", paused" : ""}`,
    [state.remainingMs, state.isPaused],
  );

  return (
    <Progress
      aria-label={phaseSummary(descriptor.kind, positional)}
      value={Math.round((descriptor.durationMs - state.remainingMs) / 1000)}
      max={Math.round(descriptor.durationMs / 1000)}
      getValueLabel={getValueLabel}
      className={
        state.isPaused
          ? "relative block opacity-60 transition-opacity duration-200"
          : "relative block transition-opacity duration-200"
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
    </Progress>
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
  const { pause, resume } = controls;

  const onPausedChange = useCallback(
    (paused: boolean) => (paused ? pause() : resume()),
    [pause, resume],
  );

  return (
    <div className="flex" style={rhythmGapStyle}>
      <Captioned caption="Reset">
        <Button
          variant="outline"
          size="lg"
          aria-label="Reset workout"
          onClick={controls.reset}
          style={sideButtonStyle}
        >
          <RotateCcwIcon aria-hidden="true" style={sideIconStyle} />
        </Button>
      </Captioned>

      <Captioned caption={isPaused ? "Resume" : "Pause"}>
        <Toggle
          variant="default"
          size="lg"
          className="rounded-full"
          aria-label="Pause workout"
          pressed={isPaused}
          onPressedChange={onPausedChange}
          style={pauseButtonStyle}
        >
          {isPaused ? (
            <PlayIcon aria-hidden="true" style={pauseIconStyle} />
          ) : (
            <PauseIcon aria-hidden="true" style={pauseIconStyle} />
          )}
        </Toggle>
      </Captioned>

      <Captioned caption="Skip">
        <Button
          variant="outline"
          size="lg"
          aria-label="Skip phase"
          onClick={controls.skip}
          style={sideButtonStyle}
        >
          <SkipForwardIcon aria-hidden="true" style={sideIconStyle} />
        </Button>
      </Captioned>
    </div>
  );
}

// A visible word under an icon button; the button carries its own accessible name.
function Captioned({ caption, children }: { caption: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-1.5">
      <div className="grid place-items-center" style={controlSlotStyle}>
        {children}
      </div>

      <span aria-hidden="true" className="text-muted-foreground text-xs font-medium">
        {caption}
      </span>
    </div>
  );
}
