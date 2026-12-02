import { createCollection, localStorageCollectionOptions } from "@tanstack/db";
import type { Collection, LocalStorageCollectionUtils } from "@tanstack/db";

import type { ActionId } from "../content/action";
import { ITEM_IDS } from "../content/items";
import type { ItemId } from "../content/items";
import { SKILL_IDS } from "../content/skills";
import type { SkillId } from "../content/skills";
import { emptySave } from "../engine/engine";
import type { Save } from "../engine/engine";

const ACTIVE_KEY = "active";

type SkillRow = { id: SkillId; xp: number };

type ItemRow = { id: ItemId; count: number };

type ActiveActionRow = {
  id: typeof ACTIVE_KEY;
  actionId: ActionId;
  startedAt: number;
  lastSettledAt: number;
};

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
};

export type SaveRows = {
  skills: ReadonlyArray<SkillRow>;
  items: ReadonlyArray<ItemRow>;
  activeAction: ReadonlyArray<ActiveActionRow>;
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
  };
}

export function readSave(store: SaveStore): Save {
  return saveFromRows({
    skills: store.skills.toArray,
    items: store.items.toArray,
    activeAction: store.activeAction.toArray,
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

  if (next.activeAction === previous.activeAction) {
    return;
  }

  if (next.activeAction === null) {
    if (store.activeAction.has(ACTIVE_KEY)) {
      store.activeAction.delete(ACTIVE_KEY);
    }

    return;
  }

  upsert(store.activeAction, { id: ACTIVE_KEY, ...next.activeAction });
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
