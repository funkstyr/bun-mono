import { createCollection, localStorageCollectionOptions } from "@tanstack/db";
import type { Collection, LocalStorageCollectionUtils } from "@tanstack/db";

import type { ActionId } from "../content/action";
import { ITEM_IDS } from "../content/items";
import type { ItemId } from "../content/items";
import { SKILL_IDS } from "../content/skills";
import type { SkillId } from "../content/skills";
import { emptySave } from "../engine/engine";
import type { Save, StopReason } from "../engine/engine";

const ACTIVE_KEY = "active";

const STOP_REASON_KEY = "last";

type SkillRow = { id: SkillId; xp: number };

type ItemRow = { id: ItemId; count: number };

type ActiveActionRow = {
  id: typeof ACTIVE_KEY;
  actionId: ActionId;
  startedAt: number;
  lastSettledAt: number;
};

type StopReasonRow = { id: typeof STOP_REASON_KEY; reason: StopReason };

type RowCollection<TRow extends object, TKey extends string> = Collection<
  TRow,
  TKey,
  LocalStorageCollectionUtils,
  never,
  TRow
>;

export type SaveStore = {
  skills: RowCollection<SkillRow, SkillId>;
  items: RowCollection<ItemRow, ItemId>;
  activeAction: RowCollection<ActiveActionRow, typeof ACTIVE_KEY>;
  stopReason: RowCollection<StopReasonRow, typeof STOP_REASON_KEY>;
};

export type SaveRows = {
  skills: ReadonlyArray<SkillRow>;
  items: ReadonlyArray<ItemRow>;
  activeAction: ReadonlyArray<ActiveActionRow>;
  stopReason: ReadonlyArray<StopReasonRow>;
};

export function createSaveStore(storageKeyPrefix = "idle-rpg"): SaveStore {
  return {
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
  };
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
  };
}

export function readSave(store: SaveStore): Save {
  return saveFromRows({
    skills: store.skills.toArray,
    items: store.items.toArray,
    activeAction: store.activeAction.toArray,
    stopReason: store.stopReason.toArray,
  });
}

export function writeSave(store: SaveStore, previous: Save, next: Save): void {
  for (const skill of SKILL_IDS) {
    const xp = next.xp[skill];

    if (previous.xp[skill] === xp && store.skills.has(skill)) {
      continue;
    }

    upsert(store.skills, { id: skill, xp });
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
  }

  if (next.activeAction !== previous.activeAction) {
    if (next.activeAction === null) {
      remove(store.activeAction, ACTIVE_KEY);
    } else {
      upsert(store.activeAction, { id: ACTIVE_KEY, ...next.activeAction });
    }
  }

  if (next.stopReason !== previous.stopReason) {
    if (next.stopReason === null) {
      remove(store.stopReason, STOP_REASON_KEY);
    } else {
      upsert(store.stopReason, { id: STOP_REASON_KEY, reason: next.stopReason });
    }
  }
}

function remove<TRow extends object, TKey extends string>(
  collection: RowCollection<TRow, TKey>,
  key: TKey,
): void {
  if (collection.has(key)) {
    collection.delete(key);
  }
}

function upsert<TRow extends { id: TKey }, TKey extends string>(
  collection: RowCollection<TRow, TKey>,
  row: TRow,
): void {
  if (collection.has(row.id)) {
    collection.update(row.id, (draft) => {
      Object.assign(draft, row);
    });

    return;
  }

  collection.insert(row);
}

let defaultStore: SaveStore | null = null;

export function getDefaultSaveStore(): SaveStore {
  defaultStore ??= createSaveStore();

  return defaultStore;
}
