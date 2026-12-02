import { afterEach, expect, test } from "vitest";

import { emptySave, settle, startAction, stopAction } from "../engine/engine";
import { createSaveStore, readSave, writeSave } from "./save-store";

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
