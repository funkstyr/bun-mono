import type { Action } from "../content/action";

const titleCase = (text: string): string =>
  text.replaceAll(/\b\w/g, (letter) => letter.toUpperCase());

// A gathering card names what it gathers ("Mine copper ore" → "Copper Ore"),
// and a grouped card what it makes ("Smith bronze axe" → "Bronze Axe"): the
// Skill and group tabs already say how. Other Actions keep their full name.
export function actionTitle(action: Action): string {
  if (action.inputs.length > 0 && action.group === undefined) {
    return action.name;
  }

  return titleCase(action.name.slice(action.name.indexOf(" ") + 1));
}
