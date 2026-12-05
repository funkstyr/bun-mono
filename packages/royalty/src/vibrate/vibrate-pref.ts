import { useCallback, useSyncExternalStore } from "react";
import { type } from "arktype";
import type { Type } from "arktype";

import { perStorage } from "@projects/local-store/browser-storage";
import type { StorageApi } from "@projects/local-store/browser-storage";
import { createRowCollection, upsert } from "@projects/local-store/row-collection";
import type { RowCollection } from "@projects/local-store/row-collection";

// This device's Royalty preferences: a key of their own, so the Session and lifetime saves
// don't change shape. One row; a missing row is every default.
export const PREFS_STORAGE_KEY = "royalty:prefs";

const PREFS_ROW = "device";

type PrefsRow = { id: typeof PREFS_ROW; vibrate: boolean };

const prefsRowSchema: Type<PrefsRow> = type({ id: `'${PREFS_ROW}'`, vibrate: "boolean" });

export type PrefsStore = { prefs: RowCollection<PrefsRow, typeof PREFS_ROW> };

export function createPrefsStore(storage: StorageApi): PrefsStore {
  return {
    prefs: createRowCollection<PrefsRow, typeof PREFS_ROW>({
      storageKey: PREFS_STORAGE_KEY,
      storage,
      schema: prefsRowSchema,
    }),
  };
}

const defaultStore = perStorage(createPrefsStore);

// Off unless this device turned it on.
export function readVibrate(store: PrefsStore): boolean {
  return store.prefs.get(PREFS_ROW)?.vibrate ?? false;
}

function subscribe(listener: () => void): () => void {
  const subscription = defaultStore().prefs.subscribeChanges(listener);

  return () => {
    subscription.unsubscribe();
  };
}

const readDefault = (): boolean => readVibrate(defaultStore());

const serverSnapshot = (): boolean => false;

export type VibratePref = { vibrate: boolean; setVibrate: (on: boolean) => void };

// The Vibrate setting, shared by every Table on the page and kept across reloads.
export function useVibratePref(): VibratePref {
  const vibrate = useSyncExternalStore(subscribe, readDefault, serverSnapshot);

  const setVibrate = useCallback((on: boolean) => {
    upsert(defaultStore().prefs, { id: PREFS_ROW, vibrate: on });
  }, []);

  return { vibrate, setVibrate };
}
