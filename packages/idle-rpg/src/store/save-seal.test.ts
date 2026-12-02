import { afterEach, expect, test } from "vitest";

import { emptySave, settle, startAction } from "../engine/engine";
import type { Save } from "../engine/engine";
import { createSaveStore, readMeta, readSave, writeSave } from "./save-store";

const T0 = 1_000_000;

afterEach(() => {
  localStorage.clear();
});

function played(name: string): Save {
  const store = createSaveStore(name);
  const started = startAction(emptySave(), "mine-copper-ore", T0);
  const { save } = settle(started, T0 + 9000);

  writeSave(store, emptySave(), started);
  writeSave(store, started, save);

  return save;
}

// Edits stored JSON by hand, the way a player would in DevTools.
function tamper(key: string, from: string, to: string): void {
  const raw = localStorage.getItem(key) ?? "";

  expect(raw).toContain(from);

  localStorage.setItem(key, raw.replace(from, to));
}

test("an XP edit made in storage is rolled back on load", () => {
  const save = played("edited");

  tamper("edited:skills", '"xp":15', '"xp":1000000');

  expect(readSave(createSaveStore("edited"))).toEqual(save);
});

test("an impossible value is rolled back instead of loaded", () => {
  const save = played("invalid");

  tamper("invalid:skills", '"xp":15', '"xp":"lots"');

  expect(readSave(createSaveStore("invalid"))).toEqual(save);
});

test("backdating the Active Action to farm Offline Progress is rolled back", () => {
  const save = played("backdated");

  tamper("backdated:active-action", `"lastSettledAt":${T0 + 9000}`, '"lastSettledAt":0');

  expect(readSave(createSaveStore("backdated")).activeAction).toEqual(save.activeAction);
});

test("deleting the meta row keeps the Save's identity", () => {
  played("no-meta");

  const { saveId } = readMeta(createSaveStore("no-meta"));

  localStorage.removeItem("no-meta:meta");

  expect(readMeta(createSaveStore("no-meta")).saveId).toBe(saveId);
});

test("a Save from before sealing is kept, and edits after that are rolled back", () => {
  const save = played("legacy");

  localStorage.removeItem("legacy:sealed");

  expect(readSave(createSaveStore("legacy"))).toEqual(save);

  tamper("legacy:skills", '"xp":15', '"xp":1000000');

  expect(readSave(createSaveStore("legacy"))).toEqual(save);
});

test("an unsealed Save with impossible values starts over fresh", () => {
  played("broken");

  localStorage.removeItem("broken:sealed");

  tamper("broken:skills", '"xp":15', '"xp":-5');

  expect(readSave(createSaveStore("broken"))).toEqual(emptySave());
  expect(readMeta(createSaveStore("broken")).revision).toBe(0);
});
