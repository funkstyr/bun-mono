import { describe, expect, test } from "bun:test";

import { checkRatchet } from "./coverage-ratchet";
import type { CoverageByPackage } from "./coverage-ratchet";
import { band, coverageCell, renderReport, trend } from "./coverage-report";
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
  options: { files?: ReportInput["files"]; main?: CoverageByPackage } = {},
): ReportInput => ({
  baseline,
  current,
  main: options.main,
  ratchet: checkRatchet(baseline, current, 60),
  files: options.files ?? [],
  minLinePct: 60,
  base: "origin/main",
});

/** The body above the collapsed full table. */
const visible = (body: string): string => body.split("<details>")[0] ?? "";

const rowFor = (markdown: string, start: string): string | undefined =>
  markdown.split("\n").find((line) => line.startsWith(start));

describe("band", () => {
  test("is red under 60%, yellow from 60%, green from 80%", () => {
    expect([59.9, 60, 79.9, 80].map(band)).toEqual(["🔴", "🟡", "🟡", "🟢"]);
  });
});

describe("trend", () => {
  test("points up or down by the change, and is empty when nothing moved", () => {
    expect(trend(81.5, 80)).toBe(" ▲1.50");
    expect(trend(79, 80.25)).toBe(" ▼1.25");
    expect(trend(80.001, 80)).toBe("");
  });
});

describe("coverageCell", () => {
  test("shows the band, the number and the change against main", () => {
    expect(coverageCell(93.22, 93.1)).toBe("🟢 93.22% ▲0.12");
    expect(coverageCell(43.5, undefined)).toBe("🔴 43.50%");
  });
});

describe("renderReport", () => {
  test("passes quietly when every package meets the floor and nothing changed", () => {
    const section = renderReport(input({}, { a: cov(90) }, { main: { a: cov(90) } }));

    expect(section.status).toBe("pass");
    expect(section.detail).toBe("");
    expect(visible(section.body)).toBe(
      "**Coverage**: no package changed, and every one meets the 60% floor.\n\n",
    );
    expect(section.body).toContain("<details><summary>All 1 packages</summary>");
    expect(section.body).not.toContain("Changed files");
  });

  test("lists only packages that changed against main or sit below the floor", () => {
    const section = renderReport(
      input(
        { low: cov(40) },
        { same: cov(90), moved: cov(85), low: cov(40), fresh: cov(70) },
        { main: { same: cov(90), moved: cov(84), low: cov(40) } },
      ),
    );

    const shown = visible(section.body);

    expect(rowFor(shown, "| same |")).toBeUndefined();
    expect(rowFor(shown, "| moved |")).toBe(
      "| moved | 🟢 85.00% ▲1.00 | 🟢 85.00% ▲1.00 | 🟢 85.00% ▲1.00 | 🟢 85.00% ▲1.00 | ✅ |",
    );
    expect(rowFor(shown, "| low |")).toBe(
      "| low | 🔴 40.00% | 🔴 40.00% | 🔴 40.00% | 🔴 40.00% | ✅ |",
    );
    expect(rowFor(shown, "| fresh (new) |")).toContain("🟡 70.00%");
    expect(rowFor(section.body, "| same |")).toContain("🟢 90.00%");
  });

  test("fails a package that falls below the floor, and says how many", () => {
    const section = renderReport(input({}, { a: cov(80, 59.5, 80, 80) }));

    expect(section.status).toBe("fail");
    expect(section.detail).toBe("1 package");
    expect(rowFor(visible(section.body), "| a |")).toBe(
      "| a | 🟢 80.00% | 🔴 59.50% | 🟢 80.00% | 🟢 80.00% | ❌ |",
    );
    expect(section.body).toContain("coverage-policy.json");
  });

  test("fails a baselined package that slips, or wrote no summary", () => {
    const section = renderReport(input({ down: cov(30), gone: cov(50) }, { down: cov(29) }));

    expect(section.detail).toBe("2 packages");
    expect(rowFor(section.body, "| down |")).toEndWith("| ❌ |");
    expect(rowFor(section.body, "| gone |")).toBe(
      "| gone | no coverage | no coverage | no coverage | no coverage | ❌ |",
    );
  });

  test("lists changed files with their line coverage, status and exemption reason", () => {
    const section = renderReport(
      input(
        {},
        {},
        {
          files: [
            { file: "a/src/ok.ts", status: "pass", linePct: 75 },
            { file: "a/src/low.ts", status: "fail", linePct: 12.3 },
            { file: "a/src/routes/x.tsx", status: "exempt", reason: "route wiring" },
          ],
        },
      ),
    );

    expect(section.status).toBe("fail");
    expect(section.detail).toBe("1 file");
    expect(section.body).toContain("(each needs ≥ 60% lines)");
    expect(section.body).toContain("| `a/src/ok.ts` | 🟡 75.00% | ✅ |");
    expect(section.body).toContain("| `a/src/low.ts` | 🔴 12.30% | ❌ |");
    expect(section.body).toContain("| `a/src/routes/x.tsx` | – | exempt: route wiring |");
  });

  test("escapes pipes and backticks so a path cannot break the table", () => {
    const section = renderReport(
      input({}, {}, { files: [{ file: "a/src/x|`y`.ts", status: "pass", linePct: 90 }] }),
    );

    expect(section.body).toContain("| `a/src/x\\|'y'.ts` | 🟢 90.00% | ✅ |");
  });
});
