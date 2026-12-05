import { describe, expect, test } from "bun:test";

import { renderLintSection, warningsInFiles } from "./lint-warnings";
import type { LintWarning } from "./lint-warnings";

const warning = (file: string, line: number, rule = "eslint(max-lines)"): LintWarning => ({
  file,
  line,
  rule,
  message: "File has too many lines (535).",
  help: "Maximum allowed is 400.",
});

describe("warningsInFiles", () => {
  test("keeps only warnings in the given files, sorted by file then line", () => {
    const warnings = [
      warning("b.ts", 9),
      warning("a.ts", 30),
      warning("c.ts", 1),
      warning("a.ts", 2),
    ];

    expect(warningsInFiles(warnings, ["a.ts", "b.ts"]).map((w) => `${w.file}:${w.line}`)).toEqual([
      "a.ts:2",
      "a.ts:30",
      "b.ts:9",
    ]);
  });
});

describe("renderLintSection", () => {
  test("passes with no body when there are no warnings, so only its badge shows", () => {
    expect(renderLintSection([])).toEqual({
      kind: "section",
      name: "lint",
      status: "pass",
      detail: "",
      body: "",
    });
  });

  test("lists each warning with its place, rule, message and help", () => {
    const section = renderLintSection([warning("packages/royalty/src/use-game.ts", 679)]);

    expect(section.status).toBe("warn");
    expect(section.detail).toBe("1");
    expect(section.body).toContain("**⚠️ Lint warnings in changed files (1)**");
    expect(section.body).toContain(
      "- `packages/royalty/src/use-game.ts:679` **eslint(max-lines)**: File has too many lines (535). Maximum allowed is 400.",
    );
  });

  test("keeps a backtick in a message from breaking the code span", () => {
    const { body } = renderLintSection([{ ...warning("a.ts", 1), message: "Use `const`" }]);

    expect(body).toContain("Use 'const'");
  });

  test("lists at most 30 and counts the rest", () => {
    const many = Array.from({ length: 32 }, (_, i) => warning("a.ts", i + 1));

    expect(renderLintSection(many).body).toContain("- …and 2 more");
  });
});
