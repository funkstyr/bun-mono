import { describe, expect, test } from "bun:test";

import type { QualityFile, Section } from "./quality-section";
import { renderComment } from "./quality-summary";
import type { CommentInput } from "./quality-summary";

const section = (name: Section["name"], overrides: Partial<Section> = {}): Section => ({
  kind: "section",
  name,
  status: "pass",
  detail: "",
  body: "",
  ...overrides,
});

const coverage = section("coverage", {
  body: [
    "**Coverage** of packages that changed, are below the 60% floor, or failed (▲/▼ against main):",
    "",
    "| package | lines | branches | functions | statements | |",
    "| --- | ---: | ---: | ---: | ---: | :---: |",
    "| web | 🔴 43.23% | 🔴 37.40% | 🔴 45.78% | 🔴 43.57% | ✅ |",
    "",
    "<details><summary>All 14 packages</summary>",
    "",
    "| package | lines | branches | functions | statements | |",
    "</details>",
    "",
  ].join("\n"),
});

const bundle = section("bundle", {
  detail: "±0",
  body: "**Bundle** (gzipped JS): static 470.2 kB, web 715.7 kB. No asset changed by 1 kB or more against main.\n",
});

const e2eGroup = (group: string, passed: number, failed = 0): QualityFile => ({
  kind: "e2e",
  group,
  passed,
  failed: Array.from({ length: failed }, (_, i) => ({
    project: group,
    title: `${group} test ${i}`,
    file: "a.spec.ts",
    line: 1,
  })),
  flaky: [],
});

const green: Array<QualityFile> = [
  coverage,
  section("lint"),
  bundle,
  e2eGroup("pages", 60),
  e2eGroup("rooms", 23),
  e2eGroup("web", 30),
  { kind: "risk", tier: "medium", reason: "UI, 452 non-test lines" },
];

const render = (files: ReadonlyArray<QualityFile>, jobs?: Partial<CommentInput["jobs"]>) =>
  renderComment({
    files,
    jobs: { check: "success", e2e: "success", e2eRan: true, ...jobs },
    sha: "650fa4a1234",
    runUrl: "https://example.test/runs/1",
  });

/** Lines outside the collapsed full coverage table. */
const visibleLines = (markdown: string): Array<string> =>
  markdown
    .replace(/<details>[\s\S]*?<\/details>/, "<details/>")
    .split("\n")
    .filter((line) => line.trim() !== "");

describe("renderComment", () => {
  test("leads a green PR with one summary line and one row of badges", () => {
    const [heading, , badges] = render(green).split("\n");

    expect(heading).toBe(
      "## Quality report · ✅ all passed · Risk: medium (UI, 452 non-test lines)",
    );
    expect(badges).toBe("| Coverage ✅ | Lint ✅ | Bundle ✅ ±0 | e2e ✅ 113 |");
  });

  test("keeps a green PR short, with no table but the changed packages", () => {
    const markdown = render(green);
    const lines = visibleLines(markdown);
    const tableHeaders = lines.filter((line) => line.startsWith("| ---"));

    expect(lines.length).toBeLessThanOrEqual(15);
    expect(tableHeaders).toHaveLength(1);
    expect(markdown).not.toContain("e2e:");
    expect(markdown).toContain(
      "<sub>For 650fa4a · [run](https://example.test/runs/1) · updated on every push.</sub>",
    );
  });

  test("names the failing section in the summary and shows its body", () => {
    const failing = green.map((file) =>
      file.kind === "section" && file.name === "bundle"
        ? {
            ...file,
            status: "fail" as const,
            detail: "▲12.0 kB",
            body: "❌ **web** JS grew 12.0 kB\n",
          }
        : file,
    );

    const markdown = render(failing, { check: "failure" });

    expect(markdown).toStartWith("## Quality report · ❌ failed: Bundle · Risk: medium");
    expect(markdown).toContain("| Bundle ❌ ▲12.0 kB |");
    expect(markdown).toContain("❌ **web** JS grew 12.0 kB");
  });

  test("merges the e2e groups into one badge and one section", () => {
    const files = [
      ...green.filter((f) => f.kind !== "e2e"),
      e2eGroup("pages", 59, 1),
      e2eGroup("web", 30, 2),
    ];

    const markdown = render(files, { e2e: "failure" });

    expect(markdown).toStartWith("## Quality report · ❌ failed: e2e");
    expect(markdown).toContain("| e2e ❌ 3 failed |");
    expect(markdown.match(/e2e: 3 failed, 0 flaky, 89 passed/g)).toHaveLength(1);
    expect(markdown).toContain("**[pages]** pages test 0");
    expect(markdown).toContain("**[web]** web test 1");
  });

  test("flags a failed check job whose failing step wrote no section", () => {
    const markdown = render([coverage], { check: "failure" });

    expect(markdown).toStartWith("## Quality report · ❌ failed: check\n");
    expect(markdown).toContain(
      "| Coverage ✅ | Lint ➖ not run | Bundle ➖ not run | e2e ➖ not run |",
    );
  });

  test("shows e2e as skipped when the change can't affect it", () => {
    const files = green.filter((f) => f.kind !== "e2e");

    expect(render(files, { e2e: "success", e2eRan: false })).toContain("| e2e ⏭️ skipped |");
  });

  test("passes with warnings for lint warnings, leaving out the risk when unknown", () => {
    const files = [
      coverage,
      bundle,
      section("lint", { status: "warn", detail: "2", body: "**⚠️ Lint**\n" }),
    ];

    expect(render(files, { e2eRan: false })).toStartWith(
      "## Quality report · ⚠️ passed, with warnings\n\n| Coverage ✅ | Lint ⚠️ 2 | Bundle ✅ ±0 | e2e ⏭️ skipped |",
    );
  });
});
