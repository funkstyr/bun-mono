import { describe, expect, test } from "bun:test";

import { checkRatchet } from "./coverage-ratchet";
import type { CoverageByPackage } from "./coverage-ratchet";
import { renderReport, REPORT_MARKER } from "./coverage-report";
import type { ReportInput } from "./coverage-report";

const cov = (lines: number, branches = lines, functions = lines, statements = lines) => ({
  lines,
  branches,
  functions,
  statements,
});

const input = (
  baseline: CoverageByPackage,
  current: CoverageByPackage,
  files: ReportInput["files"] = [],
): ReportInput => ({
  baseline,
  current,
  ratchet: checkRatchet(baseline, current),
  files,
  minLinePct: 60,
  base: "origin/main",
});

const rowFor = (markdown: string, start: string): string | undefined =>
  markdown.split("\n").find((line) => line.startsWith(start));

describe("renderReport", () => {
  test("starts with the marker the workflow finds the comment by", () => {
    expect(renderReport(input({}, {})).startsWith(`${REPORT_MARKER}\n`)).toBe(true);
  });

  test("shows each metric with its delta from the baseline and a pass mark", () => {
    const markdown = renderReport(input({ a: cov(80, 70, 60, 50) }, { a: cov(81.5, 70, 60, 50) }));

    expect(markdown).toContain("## ✅ Coverage passed");
    expect(rowFor(markdown, "| a |")).toBe(
      "| a | 81.50% (+1.50) | 70.00% (+0.00) | 60.00% (+0.00) | 50.00% (+0.00) | ✅ |",
    );
  });

  test("marks a package that dropped below its baseline as failed", () => {
    const markdown = renderReport(input({ a: cov(80) }, { a: cov(80, 69.5, 80, 80) }));

    expect(markdown).toContain("## ❌ Coverage failed");
    expect(rowFor(markdown, "| a |")).toBe(
      "| a | 80.00% (+0.00) | 69.50% (-10.50) | 80.00% (+0.00) | 80.00% (+0.00) | ❌ |",
    );
  });

  test("shows a package with no baseline as new and one with no summary as failed", () => {
    const markdown = renderReport(input({ gone: cov(50) }, { fresh: cov(10) }));

    expect(rowFor(markdown, "| fresh |")).toBe(
      "| fresh | 10.00% (new) | 10.00% (new) | 10.00% (new) | 10.00% (new) | ✅ |",
    );
    expect(rowFor(markdown, "| gone |")).toBe(
      "| gone | no coverage | no coverage | no coverage | no coverage | ❌ |",
    );
  });

  test("lists changed files with their line coverage, status and exemption reason", () => {
    const markdown = renderReport(
      input({}, {}, [
        { file: "a/src/ok.ts", status: "pass", linePct: 75 },
        { file: "a/src/low.ts", status: "fail", linePct: 12.3 },
        { file: "a/src/routes/x.tsx", status: "exempt", reason: "route wiring" },
      ]),
    );

    expect(markdown).toContain("## ❌ Coverage failed");
    expect(markdown).toContain("(each needs ≥ 60% lines)");
    expect(markdown).toContain("| `a/src/ok.ts` | 75.00% | ✅ |");
    expect(markdown).toContain("| `a/src/low.ts` | 12.30% | ❌ |");
    expect(markdown).toContain("| `a/src/routes/x.tsx` | – | exempt: route wiring |");
  });

  test("says so when the diff changes no source files", () => {
    expect(renderReport(input({}, {}))).toContain(
      "No changed source files in workspaces that report coverage.",
    );
  });

  test("escapes pipes and backticks so a path cannot break the table", () => {
    const markdown = renderReport(
      input({}, {}, [{ file: "a/src/x|`y`.ts", status: "pass", linePct: 90 }]),
    );

    expect(markdown).toContain("| `a/src/x\\|'y'.ts` | 90.00% | ✅ |");
  });
});
