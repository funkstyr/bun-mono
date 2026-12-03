import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { decodeEvent, decodeIntent, isEventKind, isIntentKind } from "./kinds";
import { durable, systemOnlyIntent } from "./kinds";

// Frames recorded from every protocol version still in use. Deployed clients
// and the rooms-worker update separately, and the rooms-worker replays its
// stored event log on every load, so a frame that decoded once must always
// decode. Add a fixture when a message changes; never edit or delete one.
const FIXTURES = new URL("../fixtures/", import.meta.url);

type Fixture = { kind: string; file: string; raw: string };

function fixtures(direction: "intents" | "events"): ReadonlyArray<Fixture> {
  const folder = new URL(`${direction}/`, FIXTURES);

  return readdirSync(folder)
    .filter((file) => file.endsWith(".json"))
    .map((file) => ({
      kind: file.split(".").slice(0, 2).join("."),
      file,
      raw: readFileSync(new URL(file, folder), "utf8"),
    }));
}

const intents = fixtures("intents");
const events = fixtures("events");

describe("recorded intents", () => {
  it.each(intents)("still decodes $file", ({ raw }) => {
    expect(decodeIntent(raw)).toMatchObject({ ok: true });
  });

  it("include every intent kind", () => {
    const recorded = new Set(intents.map((f) => f.kind));

    expect(Object.keys(systemOnlyIntent).filter((kind) => !recorded.has(kind))).toEqual([]);
  });

  it("are named for a registered kind", () => {
    expect(intents.filter((f) => !isIntentKind(f.kind)).map((f) => f.file)).toEqual([]);
  });
});

describe("recorded events", () => {
  it.each(events)("still decodes $file", ({ raw }) => {
    expect(decodeEvent(raw)).toMatchObject({ ok: true });
  });

  it("include every event kind", () => {
    const recorded = new Set(events.map((f) => f.kind));

    expect(Object.keys(durable).filter((kind) => !recorded.has(kind))).toEqual([]);
  });

  it("are named for a registered kind", () => {
    expect(events.filter((f) => !isEventKind(f.kind)).map((f) => f.file)).toEqual([]);
  });
});
