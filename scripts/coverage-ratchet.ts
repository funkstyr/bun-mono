// Pure comparison for the coverage ratchet; scripts/coverage.ts does the I/O.
//
// Every package metric must stay at or above the floor (coverage-policy.json's
// `minLinePct`). A package already below the floor on some metric is recorded
// in coverage-baseline.json and may not drop below its recorded numbers, so it
// can only climb toward the floor. Packages at or above the floor aren't
// recorded, so ordinary PRs never touch the baseline file.

export const METRICS = ["lines", "branches", "functions", "statements"] as const;

export type Metric = (typeof METRICS)[number];

export type Coverage = Record<Metric, number>;

export type CoverageByPackage = Record<string, Coverage>;

export type Regression = {
  pkg: string;
  metric: Metric;
  required: number;
  current: number;
  /** "floor": the metric fell below the floor; "baseline": a package below the floor slipped further. */
  rule: "floor" | "baseline";
};

export type RatchetResult = {
  regressions: Array<Regression>;
  /** Baselined packages that produced no coverage summary. */
  missing: Array<string>;
};

/** The least a metric may read: its baseline when that's below the floor, else the floor. */
function requiredFor(
  baseline: Coverage | undefined,
  metric: Metric,
  floor: number,
): { required: number; rule: Regression["rule"] } {
  const recorded = baseline?.[metric];

  return recorded !== undefined && recorded < floor
    ? { required: recorded, rule: "baseline" }
    : { required: floor, rule: "floor" };
}

export function checkRatchet(
  baseline: CoverageByPackage,
  current: CoverageByPackage,
  floor: number,
): RatchetResult {
  const regressions: Array<Regression> = [];

  for (const [pkg, now] of Object.entries(current)) {
    for (const metric of METRICS) {
      const { required, rule } = requiredFor(baseline[pkg], metric, floor);

      if (now[metric] < required) {
        regressions.push({ pkg, metric, required, current: now[metric], rule });
      }
    }
  }

  const missing = Object.keys(baseline).filter((pkg) => current[pkg] === undefined);

  return { regressions, missing };
}

/** Floors to two decimals, so the run that wrote a baseline always passes it. */
function floor2(pct: number): number {
  return Math.floor(pct * 100) / 100;
}

/** Records only the packages with a metric below the floor. */
export function toBaseline(current: CoverageByPackage, floor: number): CoverageByPackage {
  const entries = Object.entries(current)
    .filter(([, c]) => METRICS.some((metric) => c[metric] < floor))
    .toSorted(([a], [b]) => a.localeCompare(b))
    .map(([pkg, c]): [string, Coverage] => [
      pkg,
      {
        lines: floor2(c.lines),
        branches: floor2(c.branches),
        functions: floor2(c.functions),
        statements: floor2(c.statements),
      },
    ]);

  return Object.fromEntries(entries);
}
