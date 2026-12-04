import { describe, expect, test } from "bun:test";

import { checkRatchet } from "./coverage-ratchet";
import type { CoverageByPackage } from "./coverage-ratchet";
import { renderReport } from "./coverage-report";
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
  ratchet: checkRatchet(baseline, current, 60),
  files,
  minLinePct: 60,
  base: "origin/main",
});

const rowFor = (markdown: string, start: string): string | undefined =>
  markdown.split("\n").find((line) => line.startsWith(start));

describe("renderReport", () => {
  test("is a section of the quality report, headed by its verdict", () => {
    expect(renderReport(input({}, {})).startsWith("### ✅ Coverage passed\n")).toBe(true);
  });

  test("shows a package above the floor with its numbers and a pass mark, no baseline needed", () => {
    const markdown = renderReport(input({}, { a: cov(81.5, 70, 60, 95) }));

    expect(markdown).toContain("### ✅ Coverage passed");
    expect(markdown).toContain("#### Packages (each metric ≥ 60%, or no lower than its baseline)");
    expect(rowFor(markdown, "| a |")).toBe("| a | 81.50% | 70.00% | 60.00% | 95.00% | ✅ |");
  });

  test("fails a package that falls below the floor", () => {
    const markdown = renderReport(input({}, { a: cov(80, 59.5, 80, 80) }));

    expect(markdown).toContain("### ❌ Coverage failed");
    expect(rowFor(markdown, "| a |")).toBe("| a | 80.00% | 59.50% | 80.00% | 80.00% | ❌ |");
  });

  test("shows a package below the floor against its baseline, failing when it slips", () => {
    const markdown = renderReport(
      input(
        { up: cov(30), down: cov(30) },
        { up: cov(31.5, 30, 30, 30), down: cov(30, 29, 30, 30) },
      ),
    );

    expect(rowFor(markdown, "| up |")).toBe(
      "| up | 31.50% (+1.50) | 30.00% (+0.00) | 30.00% (+0.00) | 30.00% (+0.00) | ✅ |",
    );
    expect(rowFor(markdown, "| down |")).toBe(
      "| down | 30.00% (+0.00) | 29.00% (-1.00) | 30.00% (+0.00) | 30.00% (+0.00) | ❌ |",
    );
  });

  test("fails a baselined package with no summary", () => {
    const markdown = renderReport(input({ gone: cov(50) }, {}));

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

    expect(markdown).toContain("### ❌ Coverage failed");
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
