import type { Action, ActionId } from "../content/action";
import { getAction } from "../content/catalog";
import type { ItemId } from "../content/items";
import type { SkillId } from "../content/skills";

export type ActiveAction = {
  actionId: ActionId;
  startedAt: number;
  lastSettledAt: number;
};

export type Save = {
  xp: Readonly<Record<SkillId, number>>;
  items: Readonly<Partial<Record<ItemId, number>>>;
  activeAction: ActiveAction | null;
};

export type SettleResult = {
  save: Save;
  completions: number;
};

const NO_XP: Readonly<Record<SkillId, number>> = { mining: 0 };

export function emptySave(): Save {
  return { xp: NO_XP, items: {}, activeAction: null };
}

export function startAction(save: Save, actionId: ActionId, now: number): Save {
  if (save.activeAction?.actionId === actionId) {
    return save;
  }

  const settled = stopAction(save, now);

  return { ...settled, activeAction: { actionId, startedAt: now, lastSettledAt: now } };
}

export function stopAction(save: Save, now: number): Save {
  if (save.activeAction === null) {
    return save;
  }

  return { ...settle(save, now).save, activeAction: null };
}

export function settle(save: Save, now: number): SettleResult {
  const active = save.activeAction;

  if (active === null) {
    return { save, completions: 0 };
  }

  const action = getAction(active.actionId);
  const completions = Math.floor((now - active.lastSettledAt) / action.intervalMs);

  if (completions <= 0) {
    return { save, completions: 0 };
  }

  return {
    save: {
      xp: { ...save.xp, [action.skill]: save.xp[action.skill] + completions * action.xp },
      items: addStacks(save.items, action.outputs, completions),
      activeAction: {
        ...active,
        lastSettledAt: active.lastSettledAt + completions * action.intervalMs,
      },
    },
    completions,
  };
}

export function completionProgress(active: ActiveAction, now: number): number {
  const { intervalMs } = getAction(active.actionId);

  return Math.min(Math.max((now - active.lastSettledAt) / intervalMs, 0), 1);
}

export function nextCompletionAt(active: ActiveAction): number {
  return active.lastSettledAt + getAction(active.actionId).intervalMs;
}

function addStacks(items: Save["items"], stacks: Action["outputs"], times: number): Save["items"] {
  const next: Partial<Record<ItemId, number>> = { ...items };

  for (const { item, count } of stacks) {
    next[item] = (next[item] ?? 0) + count * times;
  }

  return next;
}
