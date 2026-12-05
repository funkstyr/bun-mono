#!/usr/bin/env bun
/**
 * Coverage gate. Reads `coverage/coverage-summary.json` from every workspace
 * with a `coverage` script (written by `turbo run coverage`), then checks two
 * things:
 *
 * - Packages: every package metric stays at or above the floor
 *   (`coverage-policy.json`'s `minLinePct`). A package already below it is
 *   recorded in `coverage-baseline.json` and may not drop below those numbers.
 * - Floor: every source file changed since the merge base with
 *   `COVERAGE_BASE` (default `origin/main`) has the line coverage
 *   `coverage-policy.json` asks for, unless the policy exempts it.
 *
 *   bun run coverage          # run coverage, report, check both
 *   bun run coverage:update   # run coverage, rewrite the below-floor baseline
 *
 * - `COVERAGE_REPORT=<path>` writes the coverage section of the PR quality
 *   report (JSON; `bun scripts/quality-report.ts` renders it). It's written
 *   before the exit code is decided, so a failing run still reports.
 * - `COVERAGE_TOTALS=<path>` writes each package's numbers as JSON (CI keeps
 *   main's as an artifact).
 * - `COVERAGE_MAIN=<path>` reads main's numbers, so the report can show what
 *   changed; missing is fine.
 */
import { z } from "zod";

import { changedFiles } from "./changed-files";
import { checkChangedFiles, repoPath, selectChangedSources } from "./coverage-floor";
import type { FileCoverage, FileResult } from "./coverage-floor";
import { checkRatchet, METRICS, toBaseline } from "./coverage-ratchet";
import type { Coverage, CoverageByPackage } from "./coverage-ratchet";
import { renderReport } from "./coverage-report";
import { writeQualityFile } from "./quality-section";

const BASELINE_PATH = "coverage-baseline.json";
const POLICY_PATH = "coverage-policy.json";
const DEFAULT_BASE = "origin/main";

const count = z.object({ total: z.number(), pct: z.number() });

const entrySchema = z.object({
  lines: count,
  branches: count,
  functions: count,
  statements: count,
});

// Keyed by `total` plus one absolute path per file.
const summarySchema = z.record(z.string(), entrySchema);

type SummaryEntry = z.infer<typeof entrySchema>;

const coverageSchema = z.object({
  lines: z.number(),
  branches: z.number(),
  functions: z.number(),
  statements: z.number(),
});

const baselineSchema = z.record(z.string(), coverageSchema);

const policySchema = z.object({
  minLinePct: z.number().min(0).max(100),
  exempt: z.array(z.object({ pattern: z.string().min(1), reason: z.string().min(1) })),
});

const manifestSchema = z.object({
  name: z.string(),
  scripts: z.record(z.string(), z.string()).optional(),
});

type Workspace = { name: string; dir: string };

type WorkspaceCoverage = { name: string; totals: Coverage; files: Array<[string, FileCoverage]> };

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

const totalsOf = (entry: SummaryEntry): Coverage => ({
  lines: entry.lines.pct,
  branches: entry.branches.pct,
  functions: entry.functions.pct,
  statements: entry.statements.pct,
});

const readCoverage = async ({ name, dir }: Workspace): Promise<WorkspaceCoverage | null> => {
  const file = Bun.file(`${dir}/coverage/coverage-summary.json`);

  if (!(await file.exists())) {
    return null;
  }

  const { total, ...perFile } = summarySchema.parse(await file.json());

  if (total === undefined) {
    throw new Error(`${dir}/coverage/coverage-summary.json has no "total" entry.`);
  }

  const files = Object.entries(perFile).map(([path, entry]): [string, FileCoverage] => [
    repoPath(path, dir),
    { linePct: entry.lines.pct, statements: entry.statements.total },
  ]);

  return { name, totals: totalsOf(total), files };
};

const readJson = async <T>(path: string, schema: z.ZodType<T>, fallback: T): Promise<T> => {
  const file = Bun.file(path);

  return (await file.exists()) ? schema.parse(await file.json()) : fallback;
};

const printTable = (current: CoverageByPackage): void => {
  const width = Math.max(...Object.keys(current).map((pkg) => pkg.length), "package".length);
  const header = ["package".padEnd(width), ...METRICS.map((m) => m.padStart(10))].join(" ");

  console.log(header);

  for (const [pkg, c] of Object.entries(current).toSorted(([a], [b]) => a.localeCompare(b))) {
    console.log([pkg.padEnd(width), ...METRICS.map((m) => c[m].toFixed(2).padStart(10))].join(" "));
  }
};

const printFiles = (files: ReadonlyArray<FileResult>, minLinePct: number): void => {
  console.log(`\nChanged source files (each needs >= ${minLinePct}% lines):`);

  if (files.length === 0) {
    console.log("  none");
  }

  for (const f of files) {
    const detail = f.status === "exempt" ? f.reason : `${f.linePct.toFixed(2)}%`;

    console.log(`  ${f.status.padEnd(6)} ${f.file} (${detail})`);
  }
};

const workspaces = await workspacesWithCoverage();
const results = (await Promise.all(workspaces.map(readCoverage))).filter((r) => r !== null);
const current: CoverageByPackage = Object.fromEntries(results.map((r) => [r.name, r.totals]));

printTable(current);

const policy = await readJson(POLICY_PATH, policySchema, { minLinePct: 0, exempt: [] });

if (process.argv.includes("--update")) {
  const below = toBaseline(current, policy.minLinePct);

  await Bun.write(BASELINE_PATH, `${JSON.stringify(below, null, 2)}\n`);
  console.log(
    `\nWrote ${BASELINE_PATH} (packages below the ${policy.minLinePct}% floor only). ` +
      "Commit it with the change that moved coverage.",
  );
  process.exit(0);
}

const baseline = await readJson(BASELINE_PATH, baselineSchema, {});
const ratchet = checkRatchet(baseline, current, policy.minLinePct);

const base = process.env["COVERAGE_BASE"] ?? DEFAULT_BASE;
const workspaceDirs = workspaces.map((w) => w.dir);
const sources = selectChangedSources(changedFiles(base), workspaceDirs);
const fileCoverage = new Map(results.flatMap((r) => r.files));
const files = checkChangedFiles(sources, fileCoverage, policy);

printFiles(files, policy.minLinePct);

const totalsPath = process.env["COVERAGE_TOTALS"];

if (totalsPath) {
  await Bun.write(totalsPath, `${JSON.stringify(current, null, 2)}\n`);
}

const reportPath = process.env["COVERAGE_REPORT"];

if (reportPath) {
  const { minLinePct } = policy;
  const mainPath = process.env["COVERAGE_MAIN"];
  const mainFile = mainPath ? Bun.file(mainPath) : undefined;

  const main =
    mainFile !== undefined && (await mainFile.exists())
      ? baselineSchema.parse(await mainFile.json())
      : undefined;

  await writeQualityFile(
    reportPath,
    renderReport({ baseline, current, main, ratchet, files, minLinePct, base }),
  );
  console.log(`\nWrote the report section to ${reportPath}.`);
}

for (const pkg of ratchet.missing) {
  console.error(`\n${pkg}: in ${BASELINE_PATH} but wrote no coverage-summary.json.`);
}

for (const r of ratchet.regressions) {
  const limit = r.rule === "floor" ? `the ${r.required}% floor` : `its baseline ${r.required}%`;

  console.error(`\n${r.pkg}: ${r.metric} ${r.current}% is below ${limit}.`);
}

const belowFloor = files.filter((f) => f.status === "fail");

for (const f of belowFloor) {
  console.error(
    `\n${f.file}: ${f.linePct.toFixed(2)}% lines, below the ${policy.minLinePct}% floor.`,
  );
}

if (ratchet.regressions.length > 0 || ratchet.missing.length > 0) {
  console.error(
    `\nPackage coverage failed. Add tests. A package already below the floor may drop only ` +
      `by intent (deleting code with its tests): run \`bun run coverage:update\` and justify it in the PR.`,
  );
}

if (belowFloor.length > 0) {
  console.error(
    `\nChanged-file floor failed. Add tests, or exempt the file with a reason in ${POLICY_PATH}.`,
  );
}

if (ratchet.regressions.length > 0 || ratchet.missing.length > 0 || belowFloor.length > 0) {
  process.exit(1);
}

console.log(
  "\nCoverage: every package meets the floor (or its baseline, if below it), and every changed file meets the floor.",
);
