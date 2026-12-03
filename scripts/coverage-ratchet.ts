// Pure comparison for the coverage ratchet; scripts/coverage.ts does the I/O.

export const METRICS = ["lines", "branches", "functions", "statements"] as const;

export type Metric = (typeof METRICS)[number];

export type Coverage = Record<Metric, number>;

export type CoverageByPackage = Record<string, Coverage>;

export type Regression = { pkg: string; metric: Metric; baseline: number; current: number };

export type RatchetResult = {
  regressions: Array<Regression>;
  /** Baselined packages that produced no coverage summary. */
  missing: Array<string>;
  /** Packages with coverage but no baseline yet. */
  untracked: Array<string>;
};

export function checkRatchet(
  baseline: CoverageByPackage,
  current: CoverageByPackage,
): RatchetResult {
  const regressions: Array<Regression> = [];
  const missing: Array<string> = [];

  for (const [pkg, floor] of Object.entries(baseline)) {
    const now = current[pkg];

    if (now === undefined) {
      missing.push(pkg);
      continue;
    }

    for (const metric of METRICS) {
      if (now[metric] < floor[metric]) {
        regressions.push({ pkg, metric, baseline: floor[metric], current: now[metric] });
      }
    }
  }

  const untracked = Object.keys(current).filter((pkg) => baseline[pkg] === undefined);

  return { regressions, missing, untracked };
}

/** Floors to two decimals, so the run that wrote a baseline always passes it. */
function floor2(pct: number): number {
  return Math.floor(pct * 100) / 100;
}

export function toBaseline(current: CoverageByPackage): CoverageByPackage {
  const entries = Object.entries(current)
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
