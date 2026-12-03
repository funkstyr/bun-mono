import { describe, expect, test } from "bun:test";

import { auditArgs, ignoreListSchema } from "./audit";

const accepted = { id: "GHSA-37g9-w4hg-h9qr", reason: "dev-only dependency" };

describe("ignoreListSchema", () => {
  test("accepts GHSA and numeric ids with a reason", () => {
    const list = [accepted, { id: "1112345", reason: "not reachable" }];

    expect(ignoreListSchema.parse(list)).toEqual(list);
  });

  test("rejects an entry without a reason", () => {
    expect(() => ignoreListSchema.parse([{ id: accepted.id, reason: "  " }])).toThrow();
  });

  test("rejects an id that isn't an advisory id", () => {
    expect(() => ignoreListSchema.parse([{ id: "ws", reason: "x" }])).toThrow();
  });

  test("rejects an advisory listed twice", () => {
    expect(() => ignoreListSchema.parse([accepted, accepted])).toThrow(/twice/);
  });
});

describe("auditArgs", () => {
  test("fails on high and above, ignoring each accepted advisory", () => {
    expect(auditArgs([accepted])).toEqual([
      "audit",
      "--audit-level=high",
      `--ignore=${accepted.id}`,
    ]);
  });

  test("passes extra arguments through", () => {
    expect(auditArgs([], ["--json"])).toEqual(["audit", "--audit-level=high", "--json"]);
  });
});
