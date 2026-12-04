import type { PhaseDescriptor, PhaseKind } from "../engine";
import type { SavedSet, SavedWorkout } from "../schemas";
import type { TimerAppNavigate } from "../timer-app";

export type RunnerViewProps =
  | { kind: "set"; set: SavedSet; onNavigate: TimerAppNavigate }
  | {
      kind: "workout";
      workout: SavedWorkout;
      resolvedSets: Array<SavedSet>;
      onNavigate: TimerAppNavigate;
    };

const PHASE_LABELS = {
  prep: "GET READY",
  active: "ACTIVE",
  rest: "REST",
  complete: "DONE",
} as const satisfies Record<PhaseKind, string>;

export const phaseLabel = (kind: PhaseKind): string => PHASE_LABELS[kind];

export const phaseColor = (kind: PhaseKind): string => {
  switch (kind) {
    case "prep":
      return "var(--timer-prep)";
    case "active":
      return "var(--timer-active)";
    case "rest":
      return "var(--timer-rest)";
    default:
      return "var(--foreground)";
  }
};

type CssVarStyle = React.CSSProperties & Record<`--${string}`, string>;

export const rootStyle: CssVarStyle = {
  "--ring-size": "min(clamp(240px, 70dvmin, 1200px), 50dvh)",
  "--rhythm-gap": "clamp(12px, calc(var(--ring-size) * 0.06), 80px)",
  "--btn-size": "max(44px, calc(var(--ring-size) * 0.18))",
  "--btn-pause-size": "max(48px, calc(var(--ring-size) * 0.22))",
};

export const rhythmGapStyle = { gap: "var(--rhythm-gap)" } as const;

export const phaseLabelStyle = {
  fontSize: "calc(var(--ring-size) * 0.13)",
  lineHeight: 1.1,
} as const;

export const remainingTimeStyle = {
  fontSize: "calc(var(--ring-size) * 0.28)",
  lineHeight: 1,
} as const;

export const pausedLabelStyle = {
  fontSize: "max(11px, calc(var(--ring-size) * 0.045))",
  lineHeight: 1.2,
} as const;

export const roundIndicatorStyle = {
  fontSize: "calc(var(--ring-size) * 0.075)",
  lineHeight: 1.2,
  minHeight: "1.5em",
} as const;

export const subLineStyle = {
  fontSize: "calc(var(--ring-size) * 0.055)",
  lineHeight: 1.2,
} as const;

export const sideButtonStyle = { width: "var(--btn-size)", height: "var(--btn-size)" } as const;

export const sideIconStyle = {
  width: "calc(var(--btn-size) * 0.4)",
  height: "calc(var(--btn-size) * 0.4)",
} as const;

export const pauseButtonStyle = {
  width: "var(--btn-pause-size)",
  height: "var(--btn-pause-size)",
} as const;

// Every transport button sits in a slot as tall as the pause button, so the row stays centred
// and the captions under it line up.
export const controlSlotStyle = { height: "var(--btn-pause-size)" } as const;

export const pauseIconStyle = {
  width: "calc(var(--btn-pause-size) * 0.4)",
  height: "calc(var(--btn-pause-size) * 0.4)",
} as const;

export const totalLineStyle = {
  fontSize: "max(12px, calc(var(--ring-size) * 0.05))",
  lineHeight: 1.4,
} as const;

export type PositionalLines = { upper: string; lower: string };

export function computePositional(props: RunnerViewProps, d: PhaseDescriptor): PositionalLines {
  if (props.kind === "set") {
    if (d.kind === "active" || d.kind === "rest") {
      return { upper: `Round ${d.round} of ${props.set.config.rounds}`, lower: "" };
    }

    return { upper: "", lower: "" };
  }

  const { workout } = props;
  const M = workout.slots.length;
  const R = workout.repeats;

  if (d.kind === "active" || d.kind === "rest") {
    const setIdx = d.setIdx ?? 0;
    const repeatIdx = d.repeatIdx ?? 0;
    const set = props.resolvedSets[setIdx];
    const totalRounds = set?.config.rounds ?? 0;

    return {
      upper: `${d.setName ?? ""} · Round ${d.round} of ${totalRounds}`,
      lower: `Set ${setIdx + 1} of ${M} · Pass ${repeatIdx + 1} of ${R}`,
    };
  }

  if (d.kind === "prep") {
    const setIdx = d.setIdx ?? 0;
    const repeatIdx = d.repeatIdx ?? 0;
    const isWorkoutStart = setIdx === 0 && repeatIdx === 0;

    return {
      upper: `Up next: ${d.upNextSetName ?? ""}`,
      lower: isWorkoutStart
        ? `Pass 1 of ${R}`
        : `Set ${setIdx + 1} of ${M} · Pass ${repeatIdx + 1} of ${R}`,
    };
  }

  return { upper: "", lower: "" };
}

const PHASE_NAMES = {
  prep: "Get ready",
  active: "Active",
  rest: "Rest",
  complete: "Done",
} as const satisfies Record<PhaseKind, string>;

// One line naming where the run is, e.g. "Active · Round 2 of 5", for the phase's progress bar.
export function phaseSummary(kind: PhaseKind, positional: PositionalLines): string {
  return [PHASE_NAMES[kind], positional.upper, positional.lower]
    .filter((part) => part !== "")
    .join(" · ");
}
