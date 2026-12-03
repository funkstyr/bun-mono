#!/usr/bin/env bun
/**
 * Coverage ratchet. Reads `coverage/coverage-summary.json` from every
 * workspace with a `coverage` script (written by `turbo run coverage`),
 * prints a per-package table, and fails when any package drops below its
 * numbers in `coverage-baseline.json`.
 *
 *   bun run coverage          # run coverage, report, check the ratchet
 *   bun run coverage:update   # run coverage, rewrite the baseline
 *
 * Commit the rewritten baseline when coverage improves.
 */
import { z } from "zod";

import { checkRatchet, METRICS, toBaseline } from "./coverage-ratchet";
import type { Coverage, CoverageByPackage } from "./coverage-ratchet";

const BASELINE_PATH = "coverage-baseline.json";

const pct = z.object({ pct: z.number() });

const summarySchema = z.object({
  total: z.object({ lines: pct, branches: pct, functions: pct, statements: pct }),
});

const coverageSchema = z.object({
  lines: z.number(),
  branches: z.number(),
  functions: z.number(),
  statements: z.number(),
});

const baselineSchema = z.record(z.string(), coverageSchema);

const manifestSchema = z.object({
  name: z.string(),
  scripts: z.record(z.string(), z.string()).optional(),
});

type Workspace = { name: string; dir: string };

const workspacesWithCoverage = async (): Promise<Array<Workspace>> => {
  const manifests = await Array.fromAsync(
    new Bun.Glob("{apps,packages}/*/package.json").scan({ onlyFiles: true }),
  );

  const parsed = await Promise.all(
    manifests.map(async (path) => ({
      dir: path.slice(0, -"/package.json".length),
      manifest: manifestSchema.parse(await Bun.file(path).json()),
    })),
  );

  return parsed
    .filter(({ manifest }) => manifest.scripts?.["coverage"] !== undefined)
    .map(({ dir, manifest }) => ({ name: manifest.name, dir }));
};

const readCoverage = async ({ name, dir }: Workspace): Promise<[string, Coverage] | null> => {
  const file = Bun.file(`${dir}/coverage/coverage-summary.json`);

  if (!(await file.exists())) {
    return null;
  }

  const { total } = summarySchema.parse(await file.json());

  return [
    name,
    {
      lines: total.lines.pct,
      branches: total.branches.pct,
      functions: total.functions.pct,
      statements: total.statements.pct,
    },
  ];
};

const readBaseline = async (): Promise<CoverageByPackage> => {
  const file = Bun.file(BASELINE_PATH);

  if (!(await file.exists())) {
    return {};
  }

  return baselineSchema.parse(await file.json());
};

const printTable = (current: CoverageByPackage): void => {
  const width = Math.max(...Object.keys(current).map((pkg) => pkg.length), "package".length);
  const header = ["package".padEnd(width), ...METRICS.map((m) => m.padStart(10))].join(" ");

  console.log(header);

  for (const [pkg, c] of Object.entries(current).toSorted(([a], [b]) => a.localeCompare(b))) {
    console.log([pkg.padEnd(width), ...METRICS.map((m) => c[m].toFixed(2).padStart(10))].join(" "));
  }
};

const workspaces = await workspacesWithCoverage();
const entries = await Promise.all(workspaces.map(readCoverage));
const current: CoverageByPackage = Object.fromEntries(entries.filter((e) => e !== null));

printTable(current);

if (process.argv.includes("--update")) {
  await Bun.write(BASELINE_PATH, `${JSON.stringify(toBaseline(current), null, 2)}\n`);
  console.log(`\nWrote ${BASELINE_PATH}. Commit it with the change that moved coverage.`);
  process.exit(0);
}

const { regressions, missing, untracked } = checkRatchet(await readBaseline(), current);

for (const pkg of untracked) {
  console.log(`\n${pkg}: no baseline yet. Run \`bun run coverage:update\` to add it.`);
}

for (const pkg of missing) {
  console.error(`\n${pkg}: in ${BASELINE_PATH} but wrote no coverage-summary.json.`);
}

for (const r of regressions) {
  console.error(`\n${r.pkg}: ${r.metric} ${r.current}% is below the baseline ${r.baseline}%.`);
}

if (regressions.length > 0 || missing.length > 0) {
  console.error(
    `\nCoverage ratchet failed. Add tests, or if the drop is intended, run \`bun run coverage:update\` and justify it in the PR.`,
  );
  process.exit(1);
}

console.log("\nCoverage ratchet: every package is at or above its baseline.");
