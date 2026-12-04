import { describe, expect, test } from "bun:test";

import { checkRatchet, toBaseline } from "./coverage-ratchet";

const FLOOR = 60;

const cov = (lines: number, branches = lines, functions = lines, statements = lines) => ({
  lines,
  branches,
  functions,
  statements,
});

describe("checkRatchet", () => {
  test("passes a package at or above the floor with no baseline", () => {
    const result = checkRatchet({}, { a: cov(60), b: cov(95.5) }, FLOOR);

    expect(result.regressions).toEqual([]);
    expect(result.missing).toEqual([]);
  });

  test("lets a package above the floor move freely while it stays above it", () => {
    expect(checkRatchet({}, { a: cov(61, 99, 75, 60.01) }, FLOOR).regressions).toEqual([]);
  });

  test("fails a package with no baseline that falls below the floor, metric by metric", () => {
    expect(checkRatchet({}, { a: cov(80, 59.99, 80, 80) }, FLOOR).regressions).toEqual([
      { pkg: "a", metric: "branches", required: 60, current: 59.99, rule: "floor" },
    ]);
  });

  test("holds a package below the floor at its baseline", () => {
    const result = checkRatchet({ a: cov(30, 40, 20, 30) }, { a: cov(30, 39.5, 25, 29) }, FLOOR);

    expect(result.regressions).toEqual([
      { pkg: "a", metric: "branches", required: 40, current: 39.5, rule: "baseline" },
      { pkg: "a", metric: "statements", required: 30, current: 29, rule: "baseline" },
    ]);
  });

  test("never asks more than the floor, even of a stale baseline above it", () => {
    const result = checkRatchet({ a: cov(90) }, { a: cov(60) }, FLOOR);

    expect(result.regressions).toEqual([]);
  });

  test("reports a baselined package with no coverage summary as missing", () => {
    expect(checkRatchet({ a: cov(30), b: cov(50) }, { a: cov(30) }, FLOOR).missing).toEqual(["b"]);
  });
});

describe("toBaseline", () => {
  test("keeps only packages with a metric below the floor", () => {
    expect(toBaseline({ high: cov(95), edge: cov(60), low: cov(80, 40) }, FLOOR)).toEqual({
      low: cov(80, 40),
    });
  });

  test("rounds each metric down to two decimals so a re-run never fails", () => {
    expect(toBaseline({ a: cov(55.3678, 100, 51.351, 0.009) }, FLOOR)).toEqual({
      a: cov(55.36, 100, 51.35, 0),
    });
  });

  test("sorts packages by name for stable diffs", () => {
    expect(Object.keys(toBaseline({ b: cov(1), a: cov(2) }, FLOOR))).toEqual(["a", "b"]);
  });
});
