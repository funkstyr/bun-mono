import { afterEach, expect, test } from "vitest";

import { emptySave, settle, startAction, stopAction } from "../engine/engine";
import { MAX_LEVEL, xpForLevel } from "../progression/xp-curve";
import { createSaveStore, readMeta, readSave, writeSave } from "./save-store";

const T0 = 1_000_000;

afterEach(() => {
  localStorage.clear();
});

test("a fresh store reads as an empty Save", () => {
  expect(readSave(createSaveStore())).toEqual(emptySave());
});

test("a written Save survives a reload", () => {
  const store = createSaveStore();
  const started = startAction(emptySave(), "mine-copper-ore", T0);
  const { save } = settle(started, T0 + 9000);

  writeSave(store, emptySave(), started);
  writeSave(store, started, save);

  expect(readSave(createSaveStore())).toEqual(save);
});

test("stopping removes the Active Action from storage", () => {
  const store = createSaveStore();
  const started = startAction(emptySave(), "mine-copper-ore", T0);
  const stopped = stopAction(started, T0 + 3000);

  writeSave(store, emptySave(), started);
  writeSave(store, started, stopped);

  expect(readSave(createSaveStore()).activeAction).toBeNull();
});

test("the Stop Reason survives a reload until another Action starts", () => {
  const store = createSaveStore();
  const holding = { ...emptySave(), items: { "copper-ore": 1, "tin-ore": 1 } };
  const smelting = startAction(holding, "smelt-bronze-bar", T0);
  const { save: ended } = settle(smelting, T0 + 3000);
  const restarted = startAction(ended, "mine-tin-ore", T0 + 4000);

  writeSave(store, emptySave(), smelting);
  writeSave(store, smelting, ended);

  expect(readSave(createSaveStore()).stopReason).toEqual({ kind: "out-of", item: "copper-ore" });

  writeSave(store, ended, restarted);

  expect(readSave(createSaveStore()).stopReason).toBeNull();
});

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

test("a new Save gets a UUID saveId that stays the same across reloads", () => {
  const { saveId } = readMeta(createSaveStore());

  expect(saveId).toMatch(UUID);
  expect(readMeta(createSaveStore()).saveId).toBe(saveId);
});

test("separate Saves get separate saveIds", () => {
  expect(readMeta(createSaveStore("a")).saveId).not.toBe(readMeta(createSaveStore("b")).saveId);
});

test("a new Save starts at revision 0", () => {
  expect(readMeta(createSaveStore()).revision).toBe(0);
});

test("start, a crediting settle and stop each bump the revision", () => {
  const store = createSaveStore();
  const started = startAction(emptySave(), "mine-copper-ore", T0);
  const { save: settled } = settle(started, T0 + 6000);
  const stopped = stopAction(settled, T0 + 7000);

  writeSave(store, emptySave(), started);

  expect(readMeta(store).revision).toBe(1);

  writeSave(store, started, settled);

  expect(readMeta(store).revision).toBe(2);

  writeSave(store, settled, stopped);

  expect(readMeta(createSaveStore()).revision).toBe(3);
});

test("writing an unchanged Save leaves the revision alone", () => {
  const store = createSaveStore();
  const started = startAction(emptySave(), "mine-copper-ore", T0);

  writeSave(store, emptySave(), started);
  writeSave(store, started, started);

  expect(readMeta(store).revision).toBe(1);
});

test("the Save's lastSettledAt survives a reload", () => {
  const store = createSaveStore();
  const started = startAction(emptySave(), "mine-copper-ore", T0);
  const { save: settled } = settle(started, T0 + 6500);

  writeSave(store, emptySave(), started);
  writeSave(store, started, settled);

  expect(readSave(createSaveStore()).lastSettledAt).toBe(T0 + 6000);
});

test("XP is kept exactly as earned, whatever Level the XP Curve gives it", () => {
  const earned = { ...emptySave().xp, mining: xpForLevel(MAX_LEVEL) * 3 + 7, fishing: 1234 };

  writeSave(createSaveStore(), emptySave(), { ...emptySave(), xp: earned });

  expect(readSave(createSaveStore()).xp).toEqual(earned);
});
