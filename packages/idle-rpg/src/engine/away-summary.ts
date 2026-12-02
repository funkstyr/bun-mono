import type { ItemStack } from "../content/action";
import { ITEM_IDS } from "../content/items";
import { SKILL_IDS } from "../content/skills";
import type { SkillId } from "../content/skills";
import type { Save, StopReason } from "./engine";

// The shortest absence that earns an Away Summary; shorter gaps are credited silently.
export const AWAY_SUMMARY_MIN_MS: number = 60 * 1000;

// What Offline Progress granted between two Saves.
export type AwaySummary = {
  gained: ReadonlyArray<ItemStack>;
  spent: ReadonlyArray<ItemStack>;
  xp: ReadonlyArray<{ skill: SkillId; xp: number }>;
  stopReason: StopReason | null;
};

export function awaySummary(before: Save, after: Save): AwaySummary | null {
  const deltas = ITEM_IDS.map((item) => ({
    item,
    count: (after.items[item] ?? 0) - (before.items[item] ?? 0),
  }));

  const gained = deltas.filter((delta) => delta.count > 0);

  const spent = deltas
    .filter((delta) => delta.count < 0)
    .map((delta) => ({ item: delta.item, count: -delta.count }));

  const xp = SKILL_IDS.map((skill) => ({ skill, xp: after.xp[skill] - before.xp[skill] })).filter(
    (row) => row.xp > 0,
  );

  const ended = before.activeAction !== null && after.activeAction === null;
  const stopReason = ended ? after.stopReason : null;

  if (gained.length === 0 && spent.length === 0 && xp.length === 0 && stopReason === null) {
    return null;
  }

  return { gained, spent, xp, stopReason };
}
