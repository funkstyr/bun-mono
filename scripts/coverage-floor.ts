// Pure changed-file coverage floor; scripts/coverage.ts does the I/O.

export type Exemption = { pattern: string; reason: string };

export type CoveragePolicy = {
  /** Minimum line coverage (%) for each source file a PR changes. */
  minLinePct: number;
  exempt: ReadonlyArray<Exemption>;
};

export type FileCoverage = { linePct: number; statements: number };

export type FileResult =
  | { file: string; status: "pass"; linePct: number }
  | { file: string; status: "fail"; linePct: number }
  | { file: string; status: "exempt"; reason: string };

const SOURCE = new Bun.Glob("{apps,packages}/*/src/**/*.{ts,tsx}");

// Mirrors the coverage `exclude` list in packages/config/vitest.js.
const NOT_SOURCE = [
  "**/*.{test,spec}.{ts,tsx}",
  "**/__tests__/**",
  "**/_test-utils.ts",
  "**/*.d.ts",
].map((pattern) => new Bun.Glob(pattern));

export const NO_EXECUTABLE_CODE = "no executable code";

/**
 * A coverage summary's absolute file path as a repo-relative one, cut at the
 * workspace dir rather than the cwd: a turbo cache hit can restore a summary
 * written from another checkout (or worktree) of the repo.
 */
export function repoPath(absolute: string, workspaceDir: string): string {
  const at = absolute.lastIndexOf(`/${workspaceDir}/`);

  return at === -1 ? absolute : absolute.slice(at + 1);
}

/**
 * The changed paths the floor applies to: non-test `src/` files in a
 * workspace that reports coverage. Paths are repo-relative, as git prints them.
 */
export function selectChangedSources(
  changed: ReadonlyArray<string>,
  workspaceDirs: ReadonlyArray<string>,
): Array<string> {
  const dirs = new Set(workspaceDirs);

  return changed
    .filter((file) => SOURCE.match(file))
    .filter((file) => !NOT_SOURCE.some((glob) => glob.match(file)))
    .filter((file) => dirs.has(file.split("/").slice(0, 2).join("/")))
    .toSorted();
}

const exemptionFor = (file: string, policy: CoveragePolicy): Exemption | undefined =>
  policy.exempt.find(({ pattern }) => new Bun.Glob(pattern).match(file));

/**
 * Checks each file against the policy. A listed exemption wins; a file with
 * no coverage entry or no statements (types only) is exempt automatically.
 */
export function checkChangedFiles(
  files: ReadonlyArray<string>,
  coverage: ReadonlyMap<string, FileCoverage>,
  policy: CoveragePolicy,
): Array<FileResult> {
  return files.map((file): FileResult => {
    const exemption = exemptionFor(file, policy);

    if (exemption !== undefined) {
      return { file, status: "exempt", reason: exemption.reason };
    }

    const entry = coverage.get(file);

    if (entry === undefined || entry.statements === 0) {
      return { file, status: "exempt", reason: NO_EXECUTABLE_CODE };
    }

    const status = entry.linePct >= policy.minLinePct ? "pass" : "fail";

    return { file, status, linePct: entry.linePct };
  });
}
