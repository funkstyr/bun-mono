import type { Action, ActionId, ItemStack } from "../content/action";
import { getAction } from "../content/catalog";
import type { ItemId } from "../content/items";
import type { SkillId } from "../content/skills";
import { bestTool } from "../content/tools";
import { levelForXp } from "../progression/xp-curve";

export type ActiveAction = {
  actionId: ActionId;
  startedAt: number;
  lastSettledAt: number;
};

// Why the last Active Action ended: the player stopped it, or an input ran out.
export type StopReason = { kind: "stopped" } | { kind: "out-of"; item: ItemId };

// Why an Action can't start: the Skill's Level is too low, or an input is short.
export type StartRefusal = { kind: "level"; level: number } | { kind: "inputs"; item: ItemId };

export type Save = {
  xp: Readonly<Record<SkillId, number>>;
  items: Readonly<Partial<Record<ItemId, number>>>;
  activeAction: ActiveAction | null;
  stopReason: StopReason | null;
  // When Completions were last credited; null until the first one.
  lastSettledAt: number | null;
};

export type SettleResult = {
  save: Save;
  completions: number;
};

// The most elapsed time a single settle will credit.
export const OFFLINE_CAP_MS: number = 7 * 24 * 60 * 60 * 1000;

const NO_XP: Readonly<Record<SkillId, number>> = {
  mining: 0,
  smithing: 0,
  fishing: 0,
  cooking: 0,
  woodcutting: 0,
};

export function emptySave(): Save {
  return { xp: NO_XP, items: {}, activeAction: null, stopReason: null, lastSettledAt: null };
}

export function startRefusal(save: Save, action: Action): StartRefusal | null {
  if (levelForXp(save.xp[action.skill]) < action.levelRequirement) {
    return { kind: "level", level: action.levelRequirement };
  }

  const short = shortInput(save.items, action.inputs);

  return short === null ? null : { kind: "inputs", item: short };
}

export function startAction(save: Save, actionId: ActionId, now: number): Save {
  if (save.activeAction?.actionId === actionId) {
    return save;
  }

  const settled = stopAction(save, now);

  if (startRefusal(settled, getAction(actionId)) !== null) {
    return save;
  }

  return {
    ...settled,
    activeAction: { actionId, startedAt: now, lastSettledAt: now },
    stopReason: null,
  };
}

export function stopAction(save: Save, now: number): Save {
  if (save.activeAction === null) {
    return save;
  }

  const settled = settle(save, now).save;

  if (settled.activeAction === null) {
    return settled;
  }

  return { ...settled, activeAction: null, stopReason: { kind: "stopped" } };
}

// Credits every Completion that is both due by `now` and paid for, one by one,
// and ends the Active Action the moment it can't pay for the next one. Elapsed
// time is capped at the Offline Cap; anything older is dropped, not deferred.
export function settle(save: Save, now: number): SettleResult {
  const active = save.activeAction;

  if (active === null) {
    return { save, completions: 0 };
  }

  const action = getAction(active.actionId);
  const intervalMs = effectiveIntervalMs(action, save.items);
  const from = Math.max(active.lastSettledAt, now - OFFLINE_CAP_MS);
  const due = Math.max(Math.floor((now - from) / intervalMs), 0);
  const completions = Math.min(due, affordable(save.items, action.inputs));

  const items = addStacks(
    addStacks(save.items, action.inputs, -completions),
    action.outputs,
    completions,
  );

  const short = shortInput(items, action.inputs);

  if (completions === 0 && short === null) {
    return { save, completions: 0 };
  }

  const creditedTo = from + completions * intervalMs;

  return {
    save: {
      xp: { ...save.xp, [action.skill]: save.xp[action.skill] + completions * action.xp },
      items,
      activeAction: short === null ? { ...active, lastSettledAt: creditedTo } : null,
      stopReason: short === null ? save.stopReason : { kind: "out-of", item: short },
      lastSettledAt: completions > 0 ? creditedTo : save.lastSettledAt,
    },
    completions,
  };
}

// An Action's interval after its Skill's Best Tool bonus. Tools are the only
// thing that changes an interval; Levels never do.
export function effectiveIntervalMs(action: Action, items: Save["items"]): number {
  const bonus = bestTool(action.skill, items)?.speedBonus ?? 0;

  return Math.round(action.intervalMs * (1 - bonus));
}

export function completionProgress(
  active: ActiveAction,
  items: Save["items"],
  now: number,
): number {
  const intervalMs = effectiveIntervalMs(getAction(active.actionId), items);

  return Math.min(Math.max((now - active.lastSettledAt) / intervalMs, 0), 1);
}

export function nextCompletionAt(active: ActiveAction, items: Save["items"]): number {
  return active.lastSettledAt + effectiveIntervalMs(getAction(active.actionId), items);
}

// How many Completions the held Items can pay for.
function affordable(items: Save["items"], inputs: ReadonlyArray<ItemStack>): number {
  return Math.min(...inputs.map(({ item, count }) => Math.floor((items[item] ?? 0) / count)));
}

// The first input that can't cover one more Completion, if any.
function shortInput(items: Save["items"], inputs: ReadonlyArray<ItemStack>): ItemId | null {
  return inputs.find(({ item, count }) => (items[item] ?? 0) < count)?.item ?? null;
}

function addStacks(
  items: Save["items"],
  stacks: ReadonlyArray<ItemStack>,
  times: number,
): Save["items"] {
  if (times === 0) {
    return items;
  }

  const next: Partial<Record<ItemId, number>> = { ...items };

  for (const { item, count } of stacks) {
    next[item] = (next[item] ?? 0) + count * times;
  }

  return next;
}
