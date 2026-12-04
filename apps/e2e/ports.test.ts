import { afterEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { checkoutE2EPorts, resolveE2EPorts } from "./ports";

describe("resolveE2EPorts", () => {
  test("the main checkout keeps today's ports", () => {
    const ports = resolveE2EPorts({ checkout: "/repo", isWorktree: false });

    expect(ports).toEqual({
      static: 4173,
      roomsSite: 4174,
      roomsWorker: 8788,
      server: 3100,
      web: 3101,
      inspector: undefined,
    });
  });

  test("a worktree gets six consecutive ports of its own, the same on every run", () => {
    const checkout = "/repo/.claude/worktrees/issue-189";
    const ports = resolveE2EPorts({ checkout, isWorktree: true });

    expect(resolveE2EPorts({ checkout, isWorktree: true })).toEqual(ports);
    expect(Object.values(ports)).toEqual([0, 1, 2, 3, 4, 5].map((i) => ports.static + i));
  });

  test("worktree ports stay clear of the main checkout's and the OS's ephemeral range", () => {
    for (let i = 0; i < 500; i++) {
      const ports = resolveE2EPorts({
        checkout: `/repo/.claude/worktrees/w${i}`,
        isWorktree: true,
      });

      expect(ports.static).toBeGreaterThanOrEqual(20_000);
      expect(ports.inspector).toBeLessThan(30_000);
    }
  });

  test("different worktrees get different ports", () => {
    const bases = new Set(
      [
        "issue-188",
        "issue-189",
        "issue-190",
        "issue-191",
        "issue-193",
        "issue-194",
        "issue-196",
      ].map(
        (name) =>
          resolveE2EPorts({ checkout: `/repo/.claude/worktrees/${name}`, isWorktree: true }).static,
      ),
    );

    expect(bases.size).toBe(7);
  });

  test("E2E_PORT_BASE overrides the derived ports, in the main checkout too", () => {
    for (const isWorktree of [false, true]) {
      const ports = resolveE2EPorts({ checkout: "/repo", isWorktree, portBase: "41000" });

      expect(ports).toEqual({
        static: 41_000,
        roomsSite: 41_001,
        roomsWorker: 41_002,
        server: 41_003,
        web: 41_004,
        inspector: 41_005,
      });
    }
  });

  test("an empty E2E_PORT_BASE counts as unset", () => {
    expect(resolveE2EPorts({ checkout: "/repo", isWorktree: false, portBase: "" }).static).toBe(
      4173,
    );
  });

  test.each(["abc", "80", "65531", "4000.5", "-1"])("refuses E2E_PORT_BASE=%p", (portBase) => {
    expect(() => resolveE2EPorts({ checkout: "/repo", isWorktree: false, portBase })).toThrow(
      /E2E_PORT_BASE/,
    );
  });
});

describe("checkoutE2EPorts", () => {
  const dirs: Array<string> = [];

  const checkout = (git: "dir" | "file" | "none"): string => {
    const dir = mkdtempSync(join(tmpdir(), "e2e-ports-"));
    dirs.push(dir);

    if (git === "dir") {
      mkdirSync(join(dir, ".git"));
    }

    if (git === "file") {
      writeFileSync(join(dir, ".git"), "gitdir: /repo/.git/worktrees/x\n");
    }

    return dir;
  };

  afterEach(() => {
    for (const dir of dirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("a checkout with a .git directory is the main checkout", () => {
    expect(checkoutE2EPorts(checkout("dir")).static).toBe(4173);
  });

  test("a checkout with no .git (a source tarball) uses the main checkout's ports", () => {
    expect(checkoutE2EPorts(checkout("none")).static).toBe(4173);
  });

  test("a checkout whose .git is a file is a git worktree, with ports from its path", () => {
    const dir = checkout("file");

    expect(checkoutE2EPorts(dir)).toEqual(resolveE2EPorts({ checkout: dir, isWorktree: true }));
  });

  test("E2E_PORT_BASE wins over the checkout kind", () => {
    expect(checkoutE2EPorts(checkout("file"), "42000").static).toBe(42_000);
  });
});
