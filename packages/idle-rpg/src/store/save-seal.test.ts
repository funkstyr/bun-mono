import { afterEach, expect, test } from "vitest";

import { emptySave, settle, startAction } from "../engine/engine";
import type { Save } from "../engine/engine";
import { snapshotOf } from "./save-schema";
import { readSealed, writeSealed } from "./save-seal";
import { createSaveStore, readMeta, readSave, replaceSave, writeSave } from "./save-store";

const T0 = 1_000_000;

afterEach(() => {
  localStorage.clear();
});

function played(name: string, items: Save["items"] = {}): Save {
  const store = createSaveStore(name);
  const started = startAction({ ...emptySave(), items }, "mine-copper-ore", T0);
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

test("a collection whose stored text is garbled is rolled back instead of crashing the load", () => {
  const save = played("garbled");

  localStorage.setItem("garbled:items", "{not json");

  expect(readSave(createSaveStore("garbled"))).toEqual(save);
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

function storedEntries(): Record<string, string | null> {
  const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i) ?? "");

  return Object.fromEntries(keys.map((key) => [key, localStorage.getItem(key)]));
}

// A Save written and sealed before Woodcutting existed: neither its rows nor its
// sealed copy have a Woodcutting row.
function sealedBeforeWoodcutting(name: string, items: Save["items"] = {}): Save {
  const save = played(name, items);
  const store = createSaveStore(name);
  const current = snapshotOf(save, readMeta(store));
  const old = { ...current, skills: current.skills.filter((row) => row.id !== "woodcutting") };

  replaceSave(store, old);

  writeSealed(`${name}:sealed`, old);

  expect(store.skills.has("woodcutting")).toBe(false);

  return save;
}

test("a Save sealed before Woodcutting existed loads untouched, with Woodcutting at 0 XP", () => {
  const save = sealedBeforeWoodcutting("pre-woodcutting");

  const stored = storedEntries();
  const store = createSaveStore("pre-woodcutting");

  expect(readSave(store)).toEqual(save);
  expect(readSave(store).xp.woodcutting).toBe(0);
  expect(Object.keys(stored)).toContain("pre-woodcutting:sealed");
  expect(storedEntries()).toEqual(stored);
});

test("a pre-Woodcutting Save is still protected by its seal", () => {
  const save = sealedBeforeWoodcutting("pre-woodcutting-edited");

  tamper("pre-woodcutting-edited:skills", '"xp":15', '"xp":1000000');

  expect(readSave(createSaveStore("pre-woodcutting-edited"))).toEqual(save);
});

test("the next change to a pre-Woodcutting Save writes the Woodcutting row and reseals it", () => {
  const save = sealedBeforeWoodcutting("pre-woodcutting-written");

  const store = createSaveStore("pre-woodcutting-written");
  const stopped = { ...save, activeAction: null };

  writeSave(store, save, stopped);

  expect(readSealed("pre-woodcutting-written:sealed")?.skills).toContainEqual({
    id: "woodcutting",
    xp: 0,
  });
  expect(readSave(createSaveStore("pre-woodcutting-written"))).toEqual(stopped);
});

test("axes smithed before Woodcutting speed it up as soon as the Save loads", () => {
  sealedBeforeWoodcutting("pre-woodcutting-axe", { "iron-axe": 1 });

  const loaded = readSave(createSaveStore("pre-woodcutting-axe"));
  const chopping = startAction(loaded, "chop-oak", T0 + 10_000);
  const { completions } = settle(chopping, T0 + 10_000 + 24_000);

  expect(loaded.items["iron-axe"]).toBe(1);
  expect(completions).toBe(10);
});
