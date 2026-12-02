import type { Action, ActionGroup } from "../content/action";

export type GroupedActions = { group: ActionGroup; actions: ReadonlyArray<Action> };

// Splits a Skill's Actions into their groups, in the order each group first
// appears. Empty when the Skill's Actions aren't grouped.
export function groupActions(actions: ReadonlyArray<Action>): ReadonlyArray<GroupedActions> {
  const byName = new Map<string, { group: ActionGroup; actions: Array<Action> }>();

  for (const action of actions) {
    if (action.group === undefined) {
      continue;
    }

    const entry = byName.get(action.group.name);

    if (entry === undefined) {
      byName.set(action.group.name, { group: action.group, actions: [action] });
    } else {
      entry.actions.push(action);
    }
  }

  return [...byName.values()];
}
