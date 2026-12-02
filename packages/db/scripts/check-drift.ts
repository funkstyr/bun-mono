#!/usr/bin/env bun
// Fails when src/schema has changes that no committed migration covers.
// Runs `drizzle-kit generate` (offline: it diffs the schema against the
// migration snapshots, no database needed), then checks git for new or
// modified files under src/migrations. Leaves any generated files in place
// so a local run doubles as the fix.
import { $ } from "bun";
import { resolve } from "node:path";

const packageDir = resolve(import.meta.dirname, "..");

await $`bunx drizzle-kit generate`.cwd(packageDir).quiet();

const drift = await $`git status --porcelain --untracked-files=all -- src/migrations`
  .cwd(packageDir)
  .text();

if (drift.trim() !== "") {
  console.error("db:check: the schema has changes with no committed migration:");
  console.error(drift);
  console.error(
    "Run `bun db:generate` and commit the generated files under packages/db/src/migrations.",
  );
  process.exit(1);
}

console.log("db:check: migrations match the schema.");
