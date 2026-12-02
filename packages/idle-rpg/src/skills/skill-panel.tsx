import type { JSX } from "react";

import { Tabs, TabsList, TabsPanel, TabsTab } from "@projects/core-ui/tabs";

import { ActionCard } from "../actions/action-card";
import type { Action } from "../content/action";
import { actionsForSkill } from "../content/catalog";
import { SKILL_NAMES } from "../content/skills";
import type { SkillId } from "../content/skills";
import { effectiveIntervalMs, startRefusal } from "../engine/engine";
import type { Save } from "../engine/engine";
import { ItemIcon } from "../icons/item-icon";
import { SkillIcon } from "../icons/skill-icon";
import { groupActions } from "./action-groups";
import { LevelMeter } from "./level-meter";

type SkillPanelProps = {
  skill: SkillId;
  save: Save;
  onStart: (action: Action) => void;
};

export function SkillPanel({ skill, save, onStart }: SkillPanelProps): JSX.Element {
  const actions = actionsForSkill(skill);
  const groups = groupActions(actions);

  return (
    <div className="grid gap-4">
      <header className="grid gap-2">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <SkillIcon skill={skill} className="size-6 shrink-0" />
          {SKILL_NAMES[skill]}
        </h2>

        <LevelMeter skill={skill} xp={save.xp[skill]} />
      </header>

      {groups.length === 0 ? (
        <ActionGrid actions={actions} save={save} onStart={onStart} />
      ) : (
        <Tabs defaultValue={groups[0]?.group.name} className="grid gap-3">
          <TabsList aria-label={`${SKILL_NAMES[skill]} recipes`} className="flex-wrap">
            {groups.map(({ group }) => (
              <TabsTab
                key={group.name}
                value={group.name}
                className="flex items-center gap-1 px-1.5"
              >
                <ItemIcon item={group.icon} className="size-4 shrink-0" />
                {group.name}
              </TabsTab>
            ))}
          </TabsList>

          {groups.map(({ group, actions: grouped }) => (
            <TabsPanel key={group.name} value={group.name}>
              <ActionGrid actions={grouped} save={save} onStart={onStart} />
            </TabsPanel>
          ))}
        </Tabs>
      )}
    </div>
  );
}

type ActionGridProps = {
  actions: ReadonlyArray<Action>;
  save: Save;
  onStart: (action: Action) => void;
};

function ActionGrid({ actions, save, onStart }: ActionGridProps): JSX.Element {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {actions.map((action) => {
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
  );
}
