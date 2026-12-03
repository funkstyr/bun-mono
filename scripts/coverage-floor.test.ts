import { describe, expect, test } from "bun:test";

import {
  checkChangedFiles,
  NO_EXECUTABLE_CODE,
  repoPath,
  selectChangedSources,
} from "./coverage-floor";
import type { CoveragePolicy, FileCoverage } from "./coverage-floor";

const policy: CoveragePolicy = {
  minLinePct: 60,
  exempt: [
    { pattern: "apps/*/src/routes/**", reason: "route wiring" },
    { pattern: "**/*.gen.ts", reason: "generated" },
  ],
};

const covered = (linePct: number, statements = 10): FileCoverage => ({ linePct, statements });

describe("selectChangedSources", () => {
  const dirs = ["apps/web", "packages/royalty"];

  test("keeps ts and tsx files under src/ of a workspace that reports coverage", () => {
    const changed = ["packages/royalty/src/engine.ts", "apps/web/src/components/a/b.tsx"];

    expect(selectChangedSources(changed, dirs)).toEqual([
      "apps/web/src/components/a/b.tsx",
      "packages/royalty/src/engine.ts",
    ]);
  });

  test("drops tests, test utils and declaration files", () => {
    const changed = [
      "packages/royalty/src/engine.test.ts",
      "packages/royalty/src/seat/seat.spec.tsx",
      "packages/royalty/src/__tests__/helpers.ts",
      "packages/royalty/src/_test-utils.ts",
      "packages/royalty/src/env.d.ts",
    ];

    expect(selectChangedSources(changed, dirs)).toEqual([]);
  });

  test("drops files outside src/, non-ts files and workspaces without coverage", () => {
    const changed = [
      "packages/royalty/vitest.config.ts",
      "packages/royalty/src/styles.css",
      "packages/db/src/schema.ts",
      "scripts/coverage.ts",
    ];

    expect(selectChangedSources(changed, dirs)).toEqual([]);
  });
});

describe("checkChangedFiles", () => {
  test("passes a file at the floor and fails one below it", () => {
    const coverage = new Map([
      ["a/src/at.ts", covered(60)],
      ["a/src/below.ts", covered(59.99)],
    ]);

    expect(checkChangedFiles(["a/src/at.ts", "a/src/below.ts"], coverage, policy)).toEqual([
      { file: "a/src/at.ts", status: "pass", linePct: 60 },
      { file: "a/src/below.ts", status: "fail", linePct: 59.99 },
    ]);
  });

  test("exempts a file matching a listed pattern, with its reason, whatever its coverage", () => {
    const file = "apps/web/src/routes/index.tsx";

    expect(checkChangedFiles([file], new Map([[file, covered(0)]]), policy)).toEqual([
      { file, status: "exempt", reason: "route wiring" },
    ]);
  });

  test("exempts a file with no statements or no coverage entry as having no executable code", () => {
    const coverage = new Map([["a/src/types.ts", covered(100, 0)]]);

    expect(checkChangedFiles(["a/src/types.ts", "a/src/absent.ts"], coverage, policy)).toEqual([
      { file: "a/src/types.ts", status: "exempt", reason: NO_EXECUTABLE_CODE },
      { file: "a/src/absent.ts", status: "exempt", reason: NO_EXECUTABLE_CODE },
    ]);
  });
});

describe("repoPath", () => {
  test("cuts an absolute path at its workspace dir, whichever checkout wrote it", () => {
    expect(repoPath("/ci/projects/packages/royalty/src/engine.ts", "packages/royalty")).toBe(
      "packages/royalty/src/engine.ts",
    );
    expect(repoPath("/dev/projects/.claude/worktrees/x/apps/web/src/a.tsx", "apps/web")).toBe(
      "apps/web/src/a.tsx",
    );
  });
});
