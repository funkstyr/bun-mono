import { useCallback, useMemo } from "react";
import type { JSX } from "react";

import { Meter } from "@projects/core-ui/meter";

import { SKILL_NAMES } from "../content/skills";
import type { SkillId } from "../content/skills";
import { formatXp } from "../format";
import { MAX_LEVEL, levelProgress } from "../progression/xp-curve";

type LevelMeterProps = {
  skill: SkillId;
  xp: number;
};

export function LevelMeter({ skill, xp }: LevelMeterProps): JSX.Element {
  const progress = levelProgress(xp);

  const valueLabel = useCallback(
    (): string =>
      progress.nextLevelXp === null
        ? `Level ${progress.level} (max), ${formatXp(xp)} XP`
        : `Level ${progress.level}, ${formatXp(xp)} of ${formatXp(progress.nextLevelXp)} XP to Level ${progress.level + 1}`,
    [progress.level, progress.nextLevelXp, xp],
  );

  const barStyle = useMemo(
    () => ({ width: `${Math.round(progress.fraction * 100)}%` }),
    [progress.fraction],
  );

  return (
    <Meter
      aria-label={`${SKILL_NAMES[skill]} level`}
      value={progress.level}
      min={1}
      max={MAX_LEVEL}
      getValueLabel={valueLabel}
      className="grid gap-1"
    >
      <div className="flex items-baseline justify-between text-sm">
        <span className="font-semibold">Level {progress.level}</span>

        <span className="text-muted-foreground text-xs tabular-nums">
          {progress.nextLevelXp === null
            ? `${formatXp(xp)} XP`
            : `${formatXp(xp)} / ${formatXp(progress.nextLevelXp)} XP`}
        </span>
      </div>

      <div className="bg-muted h-1.5 overflow-hidden rounded-full" aria-hidden="true">
        <div className="bg-primary h-full rounded-full" style={barStyle} />
      </div>
    </Meter>
  );
}
