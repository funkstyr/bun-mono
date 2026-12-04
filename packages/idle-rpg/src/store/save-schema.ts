import { type } from "arktype";

import type { ActionId } from "../content/action";
import { isActionId } from "../content/catalog";
import { ITEM_IDS } from "../content/items";
import type { ItemId } from "../content/items";
import { SKILL_IDS } from "../content/skills";
import type { SkillId } from "../content/skills";
import type { Save, StopReason } from "../engine/engine";

// The whole Save as one value: the unit a later sync sends and receives (ADR 0008),
// and the value the store seals.
export type SaveSnapshot = {
  format: 1;
  saveId: string;
  revision: number;
  lastSettledAt: number | null;
  skills: ReadonlyArray<{ id: SkillId; xp: number }>;
  items: ReadonlyArray<{ id: ItemId; count: number }>;
  activeAction: { actionId: ActionId; startedAt: number; lastSettledAt: number } | null;
  stopReason: StopReason | null;
};

const itemId = type.enumerated(...ITEM_IDS);

const snapshotSchema = type({
  format: "1",
  saveId: "string.uuid",
  revision: "number.integer >= 0",
  lastSettledAt: "number | null",
  skills: type({ id: type.enumerated(...SKILL_IDS), xp: "number >= 0" }).array(),
  items: type({ id: itemId, count: "number.integer >= 0" }).array(),
  activeAction: type({
    actionId: type("string").narrow(
      (id, ctx): id is ActionId => isActionId(id) || ctx.mustBe("a known Action"),
    ),
    startedAt: "number",
    lastSettledAt: "number",
  }).or("null"),
  stopReason: type({ kind: "'stopped'" }).or({ kind: "'out-of'", item: itemId }).or("null"),
});

export function snapshotOf(save: Save, meta: { saveId: string; revision: number }): SaveSnapshot {
  return {
    format: 1,
    saveId: meta.saveId,
    revision: meta.revision,
    lastSettledAt: save.lastSettledAt,
    skills: SKILL_IDS.map((id) => ({ id, xp: save.xp[id] })),
    items: ITEM_IDS.flatMap((id) => {
      const count = save.items[id];

      return count === undefined ? [] : [{ id, count }];
    }),
    activeAction: save.activeAction,
    stopReason: save.stopReason,
  };
}

// The snapshot with one row for every current Skill: a Skill added since it was
// made starts at 0 XP. Lets a Save sealed by an older version match its rows.
export function withCurrentSkills(snapshot: SaveSnapshot): SaveSnapshot {
  const xp = new Map(snapshot.skills.map((row) => [row.id, row.xp]));

  return { ...snapshot, skills: SKILL_IDS.map((id) => ({ id, xp: xp.get(id) ?? 0 })) };
}

const sealedSchema = type({ snapshot: snapshotSchema, seal: "string" });

// True when every value is one the game could have written (no NaN, negative
// counts, unknown Actions or wrong types).
export function isValidSnapshot(snapshot: SaveSnapshot): boolean {
  return !(snapshotSchema(snapshot) instanceof type.errors);
}

// Parses a snapshot from JSON text, validated whole. Throws on anything invalid.
export function parseSnapshotJson(json: string): SaveSnapshot {
  const snapshot = snapshotSchema(JSON.parse(json));

  if (snapshot instanceof type.errors) {
    throw new Error(`Invalid Save snapshot: ${snapshot.summary}`);
  }

  return snapshot;
}

// Parses a sealed copy ({ snapshot, seal }) from JSON text. Throws on anything invalid.
export function parseSealedJson(json: string): { snapshot: SaveSnapshot; seal: string } {
  const sealed = sealedSchema(JSON.parse(json));

  if (sealed instanceof type.errors) {
    throw new Error(`Invalid sealed Save: ${sealed.summary}`);
  }

  return sealed;
}
