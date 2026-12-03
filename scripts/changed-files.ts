// Files a branch changed since its merge base with `base` (e.g. origin/main):
// added, copied, modified or renamed, as repo-relative paths.
export function changedFiles(base: string): Array<string> {
  const diff = Bun.spawnSync([
    "git",
    "diff",
    "--name-only",
    "--diff-filter=ACMR",
    `${base}...HEAD`,
  ]);

  if (diff.exitCode !== 0) {
    throw new Error(`git diff against ${base} failed: ${diff.stderr.toString().trim()}`);
  }

  return diff.stdout
    .toString()
    .split("\n")
    .filter((line) => line !== "");
}
