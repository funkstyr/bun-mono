import { useCallback, useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "@tanstack/react-db";

import type { ActionId } from "./content/action";
import { AWAY_SUMMARY_MIN_MS, awaySummary } from "./engine/away-summary";
import type { AwaySummary } from "./engine/away-summary";
import { nextCompletionAt, settle, startAction, stopAction } from "./engine/engine";
import type { Save } from "./engine/engine";
import { readSave, saveFromRows, writeSave } from "./store/save-store";
import type { SaveStore } from "./store/save-store";

export type IdleGame = {
  save: Save;
  start: (actionId: ActionId) => void;
  stop: () => void;
  summary: AwaySummary | null;
  dismissSummary: () => void;
};

export function useIdleGame(store: SaveStore): IdleGame {
  const { data: skills } = useLiveQuery(() => store.skills, [store]);

  const { data: items } = useLiveQuery(() => store.items, [store]);

  const { data: activeAction } = useLiveQuery(() => store.activeAction, [store]);

  const { data: stopReason } = useLiveQuery(() => store.stopReason, [store]);

  const { data: meta } = useLiveQuery(() => store.meta, [store]);

  const save = useMemo(
    () =>
      saveFromRows({
        skills: skills ?? [],
        items: items ?? [],
        activeAction: activeAction ?? [],
        stopReason: stopReason ?? [],
        meta: meta ?? [],
      }),
    [skills, items, activeAction, stopReason, meta],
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

  // Offline Progress on load: what settling at `at` will credit, and whether
  // the absence is long enough to report. The effect below writes that settle.
  const [load] = useState(() => {
    const before = readSave(store);
    const at = Date.now();
    const lastSettledAt = before.activeAction?.lastSettledAt ?? at;

    return { at, summary: reportAbsence(before, settle(before, at).save, at - lastSettledAt) };
  });

  const [summary, setSummary] = useState<AwaySummary | null>(load.summary);

  const dismissSummary = useCallback(() => {
    setSummary(null);
  }, []);

  // Settles at `now` and returns what changed since `before`, the Save when the
  // player left, if the absence earns an Away Summary.
  const catchUp = useCallback(
    (before: Save, awayMs: number, now: number): AwaySummary | null => {
      const current = readSave(store);
      const { save: next } = settle(current, now);

      if (next !== current) {
        writeSave(store, current, next);
      }

      return reportAbsence(before, next, awayMs);
    },
    [store],
  );

  useEffect(() => {
    catchUp(readSave(store), 0, load.at);
  }, [catchUp, load.at, store]);

  useEffect(() => {
    let left: { save: Save; at: number } | null = null;

    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        left = { save: readSave(store), at: Date.now() };

        return;
      }

      if (left === null) {
        return;
      }

      const now = Date.now();
      const report = catchUp(left.save, now - left.at, now);

      left = null;

      if (report !== null) {
        setSummary(report);
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [catchUp, store]);

  return { save, start, stop, summary, dismissSummary };
}

function reportAbsence(before: Save, after: Save, awayMs: number): AwaySummary | null {
  return awayMs >= AWAY_SUMMARY_MIN_MS ? awaySummary(before, after) : null;
}
