import { createCollection, localStorageCollectionOptions } from "@tanstack/db";

import type { ActionId } from "../content/action";
import { ITEM_IDS } from "../content/items";
import type { ItemId } from "../content/items";
import { SKILL_IDS } from "../content/skills";
import type { SkillId } from "../content/skills";
import { emptySave } from "../engine/engine";
import type { Save, StopReason } from "../engine/engine";
import { replaceRows, remove, upsert } from "./row-collection";
import type { RowCollection } from "./row-collection";
import { isValidSnapshot, snapshotOf, withCurrentSkills } from "./save-schema";
import type { SaveSnapshot } from "./save-schema";
import { readSealed, sealOf, writeSealed } from "./save-seal";

const ACTIVE_KEY = "active";

const STOP_REASON_KEY = "last";

const META_KEY = "meta";

type SkillRow = { id: SkillId; xp: number };

type ItemRow = { id: ItemId; count: number };

type ActiveActionRow = {
  id: typeof ACTIVE_KEY;
  actionId: ActionId;
  startedAt: number;
  lastSettledAt: number;
};

type StopReasonRow = { id: typeof STOP_REASON_KEY; reason: StopReason };

// Whole-Save identity for future sync (ADR 0008): a device-made saveId and a
// revision bumped on every change. Rows themselves are keyed by domain ids only.
type MetaRow = {
  id: typeof META_KEY;
  saveId: string;
  revision: number;
  lastSettledAt: number | null;
};

export type SaveMeta = { saveId: string; revision: number };

export type SaveStore = {
  skills: RowCollection<SkillRow, SkillId>;
  items: RowCollection<ItemRow, ItemId>;
  activeAction: RowCollection<ActiveActionRow, typeof ACTIVE_KEY>;
  stopReason: RowCollection<StopReasonRow, typeof STOP_REASON_KEY>;
  meta: RowCollection<MetaRow, typeof META_KEY>;
  // localStorage key of the last Save the game sealed.
  sealKey: string;
};

export type SaveRows = {
  skills: ReadonlyArray<SkillRow>;
  items: ReadonlyArray<ItemRow>;
  activeAction: ReadonlyArray<ActiveActionRow>;
  stopReason: ReadonlyArray<StopReasonRow>;
  meta: ReadonlyArray<MetaRow>;
};

export function createSaveStore(storageKeyPrefix = "idle-rpg"): SaveStore {
  const store: SaveStore = {
    skills: createCollection(
      localStorageCollectionOptions<SkillRow, SkillId>({
        storageKey: `${storageKeyPrefix}:skills`,
        getKey: (row) => row.id,
        startSync: true,
      }),
    ),
    items: createCollection(
      localStorageCollectionOptions<ItemRow, ItemId>({
        storageKey: `${storageKeyPrefix}:items`,
        getKey: (row) => row.id,
        startSync: true,
      }),
    ),
    activeAction: createCollection(
      localStorageCollectionOptions<ActiveActionRow, typeof ACTIVE_KEY>({
        storageKey: `${storageKeyPrefix}:active-action`,
        getKey: (row) => row.id,
        startSync: true,
      }),
    ),
    stopReason: createCollection(
      localStorageCollectionOptions<StopReasonRow, typeof STOP_REASON_KEY>({
        storageKey: `${storageKeyPrefix}:stop-reason`,
        getKey: (row) => row.id,
        startSync: true,
      }),
    ),
    meta: createCollection(
      localStorageCollectionOptions<MetaRow, typeof META_KEY>({
        storageKey: `${storageKeyPrefix}:meta`,
        getKey: (row) => row.id,
        startSync: true,
      }),
    ),
    sealKey: `${storageKeyPrefix}:sealed`,
  };

  if (!store.meta.has(META_KEY)) {
    store.meta.insert({
      id: META_KEY,
      saveId: crypto.randomUUID(),
      revision: 0,
      lastSettledAt: null,
    });
  }

  checkSeal(store);

  return store;
}

export function saveFromRows(rows: SaveRows): Save {
  const empty = emptySave();
  const active = rows.activeAction[0];

  return {
    xp: { ...empty.xp, ...Object.fromEntries(rows.skills.map((row) => [row.id, row.xp])) },
    items: Object.fromEntries(rows.items.map((row) => [row.id, row.count])),
    activeAction:
      active === undefined
        ? null
        : {
            actionId: active.actionId,
            startedAt: active.startedAt,
            lastSettledAt: active.lastSettledAt,
          },
    stopReason: rows.stopReason[0]?.reason ?? null,
    lastSettledAt: rows.meta[0]?.lastSettledAt ?? null,
  };
}

export function readSave(store: SaveStore): Save {
  return saveFromRows({
    skills: store.skills.toArray,
    items: store.items.toArray,
    activeAction: store.activeAction.toArray,
    stopReason: store.stopReason.toArray,
    meta: store.meta.toArray,
  });
}

export function readMeta(store: SaveStore): SaveMeta {
  const meta = store.meta.get(META_KEY);

  if (meta === undefined) {
    throw new Error("Save store has no meta row");
  }

  return { saveId: meta.saveId, revision: meta.revision };
}

// Writes what changed between two Saves and, if anything did, bumps the revision.
export function writeSave(store: SaveStore, previous: Save, next: Save): void {
  let changed = false;

  for (const skill of SKILL_IDS) {
    const xp = next.xp[skill];

    if (previous.xp[skill] === xp && store.skills.has(skill)) {
      continue;
    }

    upsert(store.skills, { id: skill, xp });

    changed = true;
  }

  for (const item of ITEM_IDS) {
    const count = next.items[item];

    if (count === undefined) {
      continue;
    }

    if (previous.items[item] === count && store.items.has(item)) {
      continue;
    }

    upsert(store.items, { id: item, count });

    changed = true;
  }

  if (next.activeAction !== previous.activeAction) {
    if (next.activeAction === null) {
      remove(store.activeAction, ACTIVE_KEY);
    } else {
      upsert(store.activeAction, { id: ACTIVE_KEY, ...next.activeAction });
    }

    changed = true;
  }

  if (next.stopReason !== previous.stopReason) {
    if (next.stopReason === null) {
      remove(store.stopReason, STOP_REASON_KEY);
    } else {
      upsert(store.stopReason, { id: STOP_REASON_KEY, reason: next.stopReason });
    }

    changed = true;
  }

  if (next.lastSettledAt !== previous.lastSettledAt) {
    changed = true;
  }

  if (changed) {
    const meta = store.meta.get(META_KEY);

    upsert(store.meta, {
      id: META_KEY,
      saveId: meta?.saveId ?? crypto.randomUUID(),
      revision: (meta?.revision ?? 0) + 1,
      lastSettledAt: next.lastSettledAt,
    });

    sealSave(store);
  }
}

// Makes the store hold exactly this snapshot's Save and metadata, sealed.
export function replaceSave(store: SaveStore, snapshot: SaveSnapshot): void {
  replaceRows(store.skills, snapshot.skills);

  replaceRows(store.items, snapshot.items);

  replaceRows(
    store.activeAction,
    snapshot.activeAction === null ? [] : [{ id: ACTIVE_KEY, ...snapshot.activeAction }],
  );

  replaceRows(
    store.stopReason,
    snapshot.stopReason === null ? [] : [{ id: STOP_REASON_KEY, reason: snapshot.stopReason }],
  );

  replaceRows(store.meta, [
    {
      id: META_KEY,
      saveId: snapshot.saveId,
      revision: snapshot.revision,
      lastSettledAt: snapshot.lastSettledAt,
    },
  ]);

  sealSave(store);
}

// Rolls back edits made outside the game: the rows must match the last Save the
// game sealed. With no valid seal (a Save from before sealing, or a deleted seal)
// valid rows are trusted and sealed, and invalid ones give way to a fresh Save.
// A seal written before a Skill existed still matches: that Skill counts as 0 XP.
function checkSeal(store: SaveStore): void {
  const sealed = readSealed(store.sealKey);
  const live = snapshotOf(readSave(store), readMeta(store));
  const valid = isValidSnapshot(live);

  if (sealed !== null) {
    if (!valid || sealOf(live) !== sealOf(withCurrentSkills(sealed))) {
      replaceSave(store, sealed);
    }

    return;
  }

  if (valid) {
    writeSealed(store.sealKey, live);

    return;
  }

  replaceSave(store, snapshotOf(emptySave(), { saveId: crypto.randomUUID(), revision: 0 }));
}

function sealSave(store: SaveStore): void {
  writeSealed(store.sealKey, snapshotOf(readSave(store), readMeta(store)));
}

let defaultStore: SaveStore | null = null;

export function getDefaultSaveStore(): SaveStore {
  defaultStore ??= createSaveStore();

  return defaultStore;
}
