import { describe, expect, test } from "bun:test";

import { checkRatchet, toBaseline } from "./coverage-ratchet";

const cov = (lines: number, branches = lines, functions = lines, statements = lines) => ({
  lines,
  branches,
  functions,
  statements,
});

describe("checkRatchet", () => {
  test("passes when every package meets its baseline", () => {
    const result = checkRatchet({ a: cov(80) }, { a: cov(80) });

    expect(result.regressions).toEqual([]);
    expect(result.missing).toEqual([]);
  });

  test("passes when a package improves", () => {
    expect(checkRatchet({ a: cov(80) }, { a: cov(91.5) }).regressions).toEqual([]);
  });

  test("reports each metric that drops below its baseline", () => {
    const result = checkRatchet({ a: cov(80, 70, 60, 80) }, { a: cov(80, 69.99, 60, 79) });

    expect(result.regressions).toEqual([
      { pkg: "a", metric: "branches", baseline: 70, current: 69.99 },
      { pkg: "a", metric: "statements", baseline: 80, current: 79 },
    ]);
  });

  test("reports a baselined package with no coverage summary as missing", () => {
    expect(checkRatchet({ a: cov(80), b: cov(50) }, { a: cov(80) }).missing).toEqual(["b"]);
  });

  test("lists packages without a baseline as untracked, not as failures", () => {
    const result = checkRatchet({}, { a: cov(10) });

    expect(result.untracked).toEqual(["a"]);
    expect(result.regressions).toEqual([]);
  });
});

describe("toBaseline", () => {
  test("rounds each metric down to two decimals so a re-run never fails", () => {
    expect(toBaseline({ a: cov(85.3678, 100, 51.351, 0.009) })).toEqual({
      a: cov(85.36, 100, 51.35, 0),
    });
  });

  test("sorts packages by name for stable diffs", () => {
    expect(Object.keys(toBaseline({ b: cov(1), a: cov(2) }))).toEqual(["a", "b"]);
  });
});
