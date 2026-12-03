// Pure markdown rendering of the coverage report CI posts as a sticky PR
// comment. scripts/coverage.ts writes it; the workflow finds the comment by
// REPORT_MARKER and updates it in place.

import type { FileResult } from "./coverage-floor";
import { METRICS } from "./coverage-ratchet";
import type { Coverage, CoverageByPackage, RatchetResult } from "./coverage-ratchet";

export const REPORT_MARKER = "<!-- coverage-report -->";

export type ReportInput = {
  baseline: CoverageByPackage;
  current: CoverageByPackage;
  ratchet: RatchetResult;
  files: ReadonlyArray<FileResult>;
  minLinePct: number;
  /** The ref changed files were diffed against, e.g. `origin/main`. */
  base: string;
};

const PASS = "✅";
const FAIL = "❌";

/** Keeps a value from breaking out of its table cell or code span. */
const cell = (text: string): string => text.replaceAll("|", String.raw`\|`).replaceAll("`", "'");

const pct = (value: number): string => `${value.toFixed(2)}%`;

function delta(now: number, before: number): string {
  const d = Math.round((now - before) * 100) / 100;

  return d < 0 ? d.toFixed(2) : `+${d.toFixed(2)}`;
}

function metricCell(now: Coverage, before: Coverage | undefined, metric: keyof Coverage): string {
  if (before === undefined) {
    return `${pct(now[metric])} (new)`;
  }

  return `${pct(now[metric])} (${delta(now[metric], before[metric])})`;
}

function packageRows({ baseline, current, ratchet }: ReportInput): Array<string> {
  const failed = new Set([...ratchet.missing, ...ratchet.regressions.map((r) => r.pkg)]);
  const packages = [...new Set([...Object.keys(baseline), ...Object.keys(current)])].toSorted();

  return packages.map((pkg) => {
    const now = current[pkg];
    const status = failed.has(pkg) ? FAIL : PASS;

    const cells =
      now === undefined
        ? METRICS.map(() => "no coverage")
        : METRICS.map((metric) => metricCell(now, baseline[pkg], metric));

    return `| ${cell(pkg)} | ${cells.join(" | ")} | ${status} |`;
  });
}

function fileRow(result: FileResult): string {
  const file = `\`${cell(result.file)}\``;

  if (result.status === "exempt") {
    return `| ${file} | – | exempt: ${cell(result.reason)} |`;
  }

  return `| ${file} | ${pct(result.linePct)} | ${result.status === "pass" ? PASS : FAIL} |`;
}

export function renderReport(input: ReportInput): string {
  const { ratchet, files, minLinePct, base } = input;
  const packagesPass = ratchet.regressions.length === 0 && ratchet.missing.length === 0;
  const filesPass = files.every((f) => f.status !== "fail");

  const headline =
    packagesPass && filesPass ? `${PASS} Coverage passed` : `${FAIL} Coverage failed`;

  const packageTable = [
    `| package | ${METRICS.join(" | ")} | |`,
    `| --- | ${METRICS.map(() => "---:").join(" | ")} | :---: |`,
    ...packageRows(input),
  ];

  const fileSection =
    files.length === 0
      ? ["No changed source files in workspaces that report coverage."]
      : ["| file | lines | |", "| --- | ---: | :---: |", ...files.map(fileRow)];

  return [
    REPORT_MARKER,
    `## ${headline}`,
    "",
    "### Packages vs `coverage-baseline.json`",
    "",
    ...packageTable,
    "",
    `### Changed files vs \`${cell(base)}\` (each needs ≥ ${minLinePct}% lines)`,
    "",
    ...fileSection,
    "",
    "<sub>A file below the floor needs tests, or an exemption with a reason in `coverage-policy.json`. " +
      "A package below its baseline needs tests, or `bun run coverage:update` and a reason in the PR. " +
      "See CONTRIBUTING.md → Coverage.</sub>",
    "",
  ].join("\n");
}
