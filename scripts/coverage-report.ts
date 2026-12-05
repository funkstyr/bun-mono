// Pure markdown rendering of the coverage section of the quality report CI
// posts as one sticky PR comment. scripts/coverage.ts writes it.

import type { FileResult } from "./coverage-floor";
import { METRICS } from "./coverage-ratchet";
import type { Coverage, CoverageByPackage, RatchetResult } from "./coverage-ratchet";
import { FAIL, PASS } from "./quality-section";
import type { Section } from "./quality-section";

export type ReportInput = {
  baseline: CoverageByPackage;
  current: CoverageByPackage;
  /** main's numbers from its newest CI run; undefined when none were recorded. */
  main: CoverageByPackage | undefined;
  ratchet: RatchetResult;
  files: ReadonlyArray<FileResult>;
  minLinePct: number;
  /** The ref changed files were diffed against, e.g. `origin/main`. */
  base: string;
};

const GREEN_AT = 80;
const YELLOW_AT = 60;

/** Keeps a value from breaking out of its table cell or code span. */
const cell = (text: string): string => text.replaceAll("|", String.raw`\|`).replaceAll("`", "'");

/** GitHub comments can't colour text, so a coloured dot marks the range. */
export function band(pct: number): string {
  if (pct >= GREEN_AT) {
    return "🟢";
  }

  return pct >= YELLOW_AT ? "🟡" : "🔴";
}

const round2 = (value: number): number => Math.round(value * 100) / 100;

/** `▲0.12` / `▼1.50`, or empty when the number didn't move. */
export function trend(now: number, before: number): string {
  const d = round2(now - before);

  if (d === 0) {
    return "";
  }

  return d > 0 ? ` ▲${d.toFixed(2)}` : ` ▼${Math.abs(d).toFixed(2)}`;
}

export function coverageCell(now: number, before: number | undefined): string {
  const change = before === undefined ? "" : trend(now, before);

  return `${band(now)} ${now.toFixed(2)}%${change}`;
}

function changedFromMain(now: Coverage, main: CoverageByPackage | undefined, pkg: string) {
  if (main === undefined) {
    return false;
  }

  const before = main[pkg];

  return before === undefined || METRICS.some((m) => round2(now[m] - before[m]) !== 0);
}

function packageRow(pkg: string, input: ReportInput, failed: ReadonlySet<string>): string {
  const now = input.current[pkg];
  const before = input.main?.[pkg];
  const status = failed.has(pkg) ? FAIL : PASS;

  const cells =
    now === undefined
      ? METRICS.map(() => "no coverage")
      : METRICS.map((metric) => coverageCell(now[metric], before?.[metric]));

  const name = input.main !== undefined && before === undefined ? `${pkg} (new)` : pkg;

  return `| ${cell(name)} | ${cells.join(" | ")} | ${status} |`;
}

function packageTable(packages: ReadonlyArray<string>, input: ReportInput, failed: Set<string>) {
  return [
    `| package | ${METRICS.join(" | ")} | |`,
    `| --- | ${METRICS.map(() => "---:").join(" | ")} | :---: |`,
    ...packages.map((pkg) => packageRow(pkg, input, failed)),
  ];
}

function fileRow(result: FileResult): string {
  const file = `\`${cell(result.file)}\``;

  if (result.status === "exempt") {
    return `| ${file} | – | exempt: ${cell(result.reason)} |`;
  }

  const mark = result.status === "pass" ? PASS : FAIL;

  return `| ${file} | ${coverageCell(result.linePct, undefined)} | ${mark} |`;
}

function failureDetail(packages: number, files: number): string {
  const parts = [
    ...(packages > 0 ? [`${packages} package${packages === 1 ? "" : "s"}`] : []),
    ...(files > 0 ? [`${files} file${files === 1 ? "" : "s"}`] : []),
  ];

  return parts.join(", ");
}

export function renderReport(input: ReportInput): Section {
  const { baseline, current, main, ratchet, files, minLinePct, base } = input;
  const failed = new Set([...ratchet.missing, ...ratchet.regressions.map((r) => r.pkg)]);
  const failedFiles = files.filter((f) => f.status === "fail").length;
  const passed = failed.size === 0 && failedFiles === 0;

  const all = [...new Set([...Object.keys(baseline), ...Object.keys(current)])].toSorted();

  const listed = all.filter((pkg) => {
    const now = current[pkg];

    return (
      now === undefined ||
      failed.has(pkg) ||
      METRICS.some((m) => now[m] < minLinePct) ||
      changedFromMain(now, main, pkg)
    );
  });

  const versus = main === undefined ? "no main numbers recorded yet" : "▲/▼ against main";

  const listedSection =
    listed.length === 0
      ? [`**Coverage**: no package changed, and every one meets the ${minLinePct}% floor.`]
      : [
          `**Coverage** of packages that changed, are below the ${minLinePct}% floor, or failed (${versus}):`,
          "",
          ...packageTable(listed, input, failed),
        ];

  const fileSection =
    files.length === 0
      ? []
      : [
          "",
          `**Changed files** vs \`${cell(base)}\` (each needs ≥ ${minLinePct}% lines):`,
          "",
          "| file | lines | |",
          "| --- | ---: | :---: |",
          ...files.map(fileRow),
        ];

  const help = passed
    ? []
    : [
        "",
        "<sub>A file below the floor needs tests, or an exemption with a reason in `coverage-policy.json`. " +
          "A package below the floor needs tests; one already below it is held at `coverage-baseline.json` " +
          "until it climbs past the floor. See CONTRIBUTING.md → Coverage.</sub>",
      ];

  const body = [
    ...listedSection,
    "",
    `<details><summary>All ${all.length} packages</summary>`,
    "",
    ...packageTable(all, input, failed),
    "",
    "</details>",
    ...fileSection,
    ...help,
    "",
  ].join("\n");

  return {
    kind: "section",
    name: "coverage",
    status: passed ? "pass" : "fail",
    detail: passed ? "" : failureDetail(failed.size, failedFiles),
    body,
  };
}
