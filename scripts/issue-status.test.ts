import { describe, expect, it } from "bun:test";

import { isAlreadyOnBoard, itemOn, optionFor, parseArgs } from "./issue-status";

const OPTIONS = [
  { id: "a", name: "Backlog" },
  { id: "e", name: "Ready" },
  { id: "b", name: "In progress" },
  { id: "c", name: "In review" },
  { id: "d", name: "Done" },
];

describe("parseArgs", () => {
  it("reads an issue number, with or without #, and a status", () => {
    expect(parseArgs(["250", "in-progress"])).toEqual({ issue: 250, status: "in-progress" });
    expect(parseArgs(["#7", "in-review"])).toEqual({ issue: 7, status: "in-review" });
  });

  it("refuses a missing or unknown status, or a bad issue number", () => {
    expect(() => parseArgs(["250"])).toThrow(/usage/);
    expect(() => parseArgs(["250", "review"])).toThrow(/usage/);
    expect(() => parseArgs(["abc", "done"])).toThrow(/usage/);
    expect(() => parseArgs(["0", "done"])).toThrow(/usage/);
  });

  it("doesn't take inherited object keys as statuses", () => {
    expect(() => parseArgs(["1", "toString"])).toThrow(/usage/);
  });
});

describe("optionFor", () => {
  it("finds the column by name, whatever its case", () => {
    expect(optionFor(OPTIONS, "in-review").id).toBe("c");
    expect(optionFor([{ id: "x", name: "IN PROGRESS" }], "in-progress").id).toBe("x");
  });

  it("names the columns the board has when one is missing", () => {
    expect(() => optionFor(OPTIONS.slice(0, 2), "done")).toThrow(/no "Done".*Backlog, Ready/);
  });
});

describe("itemOn", () => {
  it("picks the issue's card on this board, not another project's", () => {
    const items = [
      { id: "other-card", projectId: "P_other" },
      { id: "board-card", projectId: "P_board" },
    ];

    expect(itemOn(items, "P_board")?.id).toBe("board-card");
    expect(itemOn(items, "P_missing")).toBeUndefined();
  });
});

describe("isAlreadyOnBoard", () => {
  it("recognises GitHub's refusal when the board's auto-add got there first", () => {
    expect(isAlreadyOnBoard("gh api failed: gh: Content already exists in this project")).toBe(
      true,
    );
    expect(isAlreadyOnBoard("gh api failed: HTTP 401")).toBe(false);
  });
});
