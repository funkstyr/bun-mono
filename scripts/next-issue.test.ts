import { describe, expect, test } from "bun:test";

import { issueFromBranch, planStack, planStackOn } from "./next-issue";

const pr = (number: number, issue: number, base = "main") => ({
  number,
  head: `issue/${issue}-slice`,
  base,
});

describe("issueFromBranch", () => {
  test("reads the issue number from an issue/N-slug branch", () => {
    expect(issueFromBranch("issue/61-mining-chain")).toBe(61);
  });

  test("ignores branches outside the convention", () => {
    expect(issueFromBranch("feat/idle-rpg")).toBeUndefined();
  });
});

describe("planStack", () => {
  test("starts off main when every blocker is closed", () => {
    expect(planStack(99, [], [])).toEqual({ kind: "main" });
  });

  test("stacks on the open PR of the only open blocker", () => {
    expect(planStack(99, [61], [pr(70, 61)])).toEqual({
      kind: "stack",
      onIssue: 61,
      branch: "issue/61-slice",
      chain: [70],
    });
  });

  test("stacks on the top blocker when the blockers already form one stack", () => {
    const prs = [pr(70, 61), pr(71, 62, "issue/61-slice")];

    expect(planStack(99, [61, 62], prs)).toEqual({
      kind: "stack",
      onIssue: 62,
      branch: "issue/62-slice",
      chain: [70, 71],
    });
  });

  test("waits when an open blocker has no open PR yet", () => {
    expect(planStack(99, [61], [])).toEqual({ kind: "wait", reason: "#61 has no open PR" });
  });

  test("waits when open blockers sit in different stacks", () => {
    expect(planStack(99, [61, 62], [pr(70, 61), pr(71, 62)])).toEqual({
      kind: "wait",
      reason: "open blockers #61, #62 are not in one stack",
    });
  });

  test("waits when the issue already has its own open PR", () => {
    const prs = [pr(69, 61), pr(70, 62, "issue/61-slice")];

    expect(planStack(62, [61], prs)).toEqual({
      kind: "wait",
      reason: "#62 already has PR #70",
    });
  });

  test("waits when another PR already sits on top of the blocker's PR", () => {
    const prs = [pr(70, 61), pr(71, 62, "issue/61-slice")];

    expect(planStack(99, [61], prs)).toEqual({
      kind: "wait",
      reason: "#61's PR already has #62 stacked on it",
    });
  });
});

describe("planStackOn", () => {
  const stack = [pr(69, 61), pr(70, 62, "issue/61-slice"), pr(73, 65, "issue/62-slice")];

  test("stacks on the chosen PR even past the issue's own blockers", () => {
    expect(planStackOn(63, [61], stack, 73)).toEqual({
      kind: "stack",
      onIssue: 65,
      branch: "issue/65-slice",
      chain: [69, 70, 73],
    });
  });

  test("refuses a PR that isn't open", () => {
    expect(planStackOn(63, [61], stack, 99)).toEqual({
      kind: "wait",
      reason: "PR #99 is not open",
    });
  });

  test("refuses a PR that already has another PR above it", () => {
    expect(planStackOn(63, [61], stack, 70)).toEqual({
      kind: "wait",
      reason: "PR #70 already has PR #73 stacked on it",
    });
  });

  test("refuses when an open blocker isn't in the chosen PR's stack", () => {
    expect(planStackOn(63, [61, 66], stack, 73)).toEqual({
      kind: "wait",
      reason: "open blocker #66 is not in PR #73's stack",
    });
  });

  test("refuses when the issue already has its own PR", () => {
    expect(planStackOn(65, [], stack, 73)).toEqual({
      kind: "wait",
      reason: "#65 already has PR #73",
    });
  });
});
