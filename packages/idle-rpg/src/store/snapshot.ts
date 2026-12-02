import { type } from "arktype";

import type { ActionId } from "../content/action";
import { ACTIONS } from "../content/catalog";
import { ITEM_IDS } from "../content/items";
import type { ItemId } from "../content/items";
import { SKILL_IDS } from "../content/skills";
import type { SkillId } from "../content/skills";
import type { StopReason } from "../engine/engine";
import { readMeta, readSave, replaceSave } from "./save-store";
import type { SaveStore } from "./save-store";

// The whole Save as one value: the unit a later sync sends and receives (ADR 0008).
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
    actionId: type.enumerated(...ACTIONS.map((action) => action.id)),
    startedAt: "number",
    lastSettledAt: "number",
  }).or("null"),
  stopReason: type({ kind: "'stopped'" }).or({ kind: "'out-of'", item: itemId }).or("null"),
});

export function toSnapshot(store: SaveStore): SaveSnapshot {
  const save = readSave(store);
  const { saveId, revision } = readMeta(store);

  return {
    format: 1,
    saveId,
    revision,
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

// The I/O boundary: a snapshot arrives as JSON text and is validated whole.
// Nothing is written until a valid snapshot reaches `fromSnapshot`.
export function parseSnapshot(json: string): SaveSnapshot {
  const snapshot = snapshotSchema(JSON.parse(json));

  if (snapshot instanceof type.errors) {
    throw new Error(`Invalid Save snapshot: ${snapshot.summary}`);
  }

  return snapshot;
}

// Makes the store hold exactly this snapshot's Save and metadata.
export function fromSnapshot(store: SaveStore, snapshot: SaveSnapshot): void {
  replaceSave(store, {
    meta: {
      saveId: snapshot.saveId,
      revision: snapshot.revision,
      lastSettledAt: snapshot.lastSettledAt,
    },
    skills: snapshot.skills,
    items: snapshot.items,
    activeAction: snapshot.activeAction,
    stopReason: snapshot.stopReason,
  });
}
