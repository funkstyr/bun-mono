import { afterEach, expect, test } from "vitest";

import { emptySave, settle, startAction } from "../engine/engine";
import type { Save } from "../engine/engine";
import { createSaveStore, readMeta, readSave, writeSave } from "./save-store";
import { fromSnapshot, parseSnapshot, toSnapshot } from "./snapshot";

const T0 = 1_000_000;

afterEach(() => {
  localStorage.clear();
});

function playedStore(name: string): Save {
  const store = createSaveStore(name);
  const holding = { ...emptySave(), items: { "copper-ore": 10, "tin-ore": 3 } };
  const started = startAction(holding, "smelt-bronze-bar", T0);
  const { save } = settle(started, T0 + 9000);

  writeSave(store, emptySave(), holding);
  writeSave(store, holding, started);
  writeSave(store, started, save);

  return save;
}

test("restoring a snapshot gives back the same Save and metadata", () => {
  const save = playedStore("source");
  const snapshot = toSnapshot(createSaveStore("source"));
  const target = createSaveStore("target");

  fromSnapshot(target, snapshot);

  expect(readSave(createSaveStore("target"))).toEqual(save);
  expect(readMeta(createSaveStore("target"))).toEqual(readMeta(createSaveStore("source")));
  expect(toSnapshot(createSaveStore("target"))).toEqual(snapshot);
});

test("a snapshot survives JSON, the way it will travel to the server", () => {
  playedStore("source");

  const snapshot = toSnapshot(createSaveStore("source"));
  const target = createSaveStore("target");

  fromSnapshot(target, parseSnapshot(JSON.stringify(snapshot)));

  expect(toSnapshot(target)).toEqual(snapshot);
});

test("restoring replaces the whole Save, including rows the snapshot lacks", () => {
  const fresh = toSnapshot(createSaveStore("empty"));

  playedStore("played");

  const played = createSaveStore("played");

  fromSnapshot(played, fresh);

  expect(readSave(played)).toEqual(emptySave());
  expect(readMeta(played).saveId).toBe(fresh.saveId);
});

test("an invalid snapshot is rejected and changes nothing", () => {
  const save = playedStore("played");
  const store = createSaveStore("played");
  const before = toSnapshot(store);

  const broken = {
    ...before,
    items: [...before.items, { id: "gold-coin", count: 5 }],
  };

  expect(() => {
    fromSnapshot(store, parseSnapshot(JSON.stringify(broken)));
  }).toThrow(/snapshot/i);
  expect(readSave(createSaveStore("played"))).toEqual(save);
  expect(toSnapshot(createSaveStore("played"))).toEqual(before);
});

test.each([
  ["a missing saveId", { saveId: undefined }],
  ["a negative revision", { revision: -1 }],
  ["an unknown Action", { activeAction: { actionId: "dig", startedAt: 0, lastSettledAt: 0 } }],
  ["a fractional Item count", { items: [{ id: "copper-ore", count: 1.5 }] }],
  ["an unknown format", { format: 2 }],
])("a snapshot with %s is rejected", (_, patch) => {
  playedStore("played");

  const store = createSaveStore("played");

  expect(() => parseSnapshot(JSON.stringify({ ...toSnapshot(store), ...patch }))).toThrow(
    /snapshot/i,
  );
});
