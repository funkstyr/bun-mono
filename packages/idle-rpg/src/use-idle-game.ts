import { useCallback, useEffect, useMemo } from "react";
import { useLiveQuery } from "@tanstack/react-db";

import type { ActionId } from "./content/action";
import { nextCompletionAt, settle, startAction, stopAction } from "./engine/engine";
import type { Save } from "./engine/engine";
import { readSave, saveFromRows, writeSave } from "./store/save-store";
import type { SaveStore } from "./store/save-store";

export type IdleGame = {
  save: Save;
  start: (actionId: ActionId) => void;
  stop: () => void;
};

export function useIdleGame(store: SaveStore): IdleGame {
  const { data: skills } = useLiveQuery(() => store.skills, [store]);

  const { data: items } = useLiveQuery(() => store.items, [store]);

  const { data: activeAction } = useLiveQuery(() => store.activeAction, [store]);

  const { data: stopReason } = useLiveQuery(() => store.stopReason, [store]);

  const save = useMemo(
    () =>
      saveFromRows({
        skills: skills ?? [],
        items: items ?? [],
        activeAction: activeAction ?? [],
        stopReason: stopReason ?? [],
      }),
    [skills, items, activeAction, stopReason],
  );

  const update = useCallback(
    (change: (current: Save, now: number) => Save) => {
      const current = readSave(store);
      const next = change(current, Date.now());

      if (next !== current) {
        writeSave(store, current, next);
      }
    },
    [store],
  );

  const start = useCallback(
    (actionId: ActionId) => {
      update((current, now) => startAction(current, actionId, now));
    },
    [update],
  );

  const stop = useCallback(() => {
    update(stopAction);
  }, [update]);

  const active = save.activeAction;
  const dueAt = active === null ? null : nextCompletionAt(active, save.items);

  useEffect(() => {
    if (dueAt === null) {
      return undefined;
    }

    let timer: ReturnType<typeof setTimeout>;

    // A timer can fire a little early; keep waiting until a Completion is really due.
    const wait = (until: number) => {
      timer = setTimeout(
        () => {
          const current = readSave(store);
          const { save: next } = settle(current, Date.now());

          if (next === current) {
            wait(until);

            return;
          }

          writeSave(store, current, next);
        },
        Math.max(until - Date.now(), 0),
      );
    };

    wait(dueAt);

    return () => {
      clearTimeout(timer);
    };
  }, [dueAt, store]);

  return { save, start, stop };
}
