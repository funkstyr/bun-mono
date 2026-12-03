#!/usr/bin/env bun
/**
 * Fail unless a PR title is a conventional commit: `type(scope)?: subject`.
 * PRs are squash-merged, so the title becomes the commit on `main`.
 *
 * Run by the `PR title` workflow with the title in `PR_TITLE`; locally,
 * `PR_TITLE="feat: x" bun scripts/check-pr-title.ts`.
 */

// The types `main` already uses, plus the rest of the common conventional set.
export const TYPES = [
  "build",
  "chore",
  "ci",
  "docs",
  "feat",
  "fix",
  "perf",
  "refactor",
  "revert",
  "test",
] as const;

const TITLE = new RegExp(String.raw`^(?:${TYPES.join("|")})(?:\([a-z0-9][a-z0-9-]*\))?!?: \S.*$`);

export const isConventionalTitle = (title: string): boolean => TITLE.test(title);

const main = () => {
  const title = process.env.PR_TITLE ?? "";

  if (isConventionalTitle(title)) {
    console.log(`PR title ok: ${title}`);

    return;
  }

  console.error(
    [
      `PR title isn't a conventional commit: ${JSON.stringify(title)}`,
      "Expected `type(scope)?: subject`, e.g. `feat(royalty): join the queue behind a full table`.",
      `Types: ${TYPES.join(", ")}. Scope is optional, lowercase, kebab-case. Add \`!\` before the colon for a breaking change.`,
    ].join("\n"),
  );
  process.exit(1);
};

if (import.meta.main) {
  main();
}
