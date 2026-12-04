import type { Action, ActionId } from "./action";
import { COOKING_ACTIONS } from "./cooking";
import { FISHING_ACTIONS } from "./fishing";
import { MINING_ACTIONS } from "./mining";
import type { SkillId } from "./skills";
import { SMITHING_ACTIONS } from "./smithing";
import { WOODCUTTING_ACTIONS } from "./woodcutting";

export const ACTIONS: ReadonlyArray<Action> = [
  ...MINING_ACTIONS,
  ...SMITHING_ACTIONS,
  ...FISHING_ACTIONS,
  ...COOKING_ACTIONS,
  ...WOODCUTTING_ACTIONS,
];

// Keyed by string so `isActionId` can look up any string without a cast.
const ACTIONS_BY_ID: ReadonlyMap<string, Action> = new Map(
  ACTIONS.map((action) => [action.id, action]),
);

// True for the id of an Action in the catalog: lets untrusted data, like a
// loaded Save, be checked against Actions generated at runtime (smithing).
export function isActionId(id: string): id is ActionId {
  return ACTIONS_BY_ID.has(id);
}

export function getAction(id: ActionId): Action {
  const action = ACTIONS_BY_ID.get(id);

  if (action === undefined) {
    throw new Error(`Unknown action: ${id}`);
  }

  return action;
}

export function actionsForSkill(skill: SkillId): ReadonlyArray<Action> {
  return ACTIONS.filter((action) => action.skill === skill);
}
