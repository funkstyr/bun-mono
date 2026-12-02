import type { JSX } from "react";

import { ActionCard } from "../actions/action-card";
import type { Action } from "../content/action";
import { actionsForSkill } from "../content/catalog";
import { SKILL_NAMES } from "../content/skills";
import type { SkillId } from "../content/skills";
import { effectiveIntervalMs, startRefusal } from "../engine/engine";
import type { Save } from "../engine/engine";
import { LevelMeter } from "./level-meter";

type SkillPanelProps = {
  skill: SkillId;
  save: Save;
  onStart: (action: Action) => void;
};

export function SkillPanel({ skill, save, onStart }: SkillPanelProps): JSX.Element {
  return (
    <div className="grid gap-4">
      <header className="grid gap-2">
        <h2 className="text-lg font-semibold">{SKILL_NAMES[skill]}</h2>

        <LevelMeter skill={skill} xp={save.xp[skill]} />
      </header>

      <div className="grid gap-3 sm:grid-cols-2">
        {actionsForSkill(skill).map((action) => {
          const running = action.id === save.activeAction?.actionId;

          return (
            <ActionCard
              key={action.id}
              action={action}
              running={running}
              intervalMs={effectiveIntervalMs(action, save.items)}
              refusal={running ? null : startRefusal(save, action)}
              onStart={onStart}
            />
          );
        })}
      </div>
    </div>
  );
}
