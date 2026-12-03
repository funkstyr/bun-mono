#!/usr/bin/env bun
/**
 * Check the layout listings (fenced ├── / └── trees) in every workspace's
 * CLAUDE.md against the files: each listed file or folder must exist, and
 * every file directly in a folder whose contents a listing enumerates must
 * be listed (tests and dotfiles excepted).
 *
 * Files are what git sees (tracked plus untracked, not ignored), so build
 * output never counts. Run by `bun check` and CI via `bun check:claude-md`;
 * exits 1 on any problem.
 */
import path from "node:path";

import { checkListings } from "./claude-md-listings";

const ROOT = path.resolve(import.meta.dir, "..");

const gitFiles = async (dir: string): Promise<Array<string>> => {
  const proc = Bun.spawn(["git", "ls-files", "-co", "--exclude-standard", "--", "."], {
    cwd: dir,
    stdout: "pipe",
  });

  const out = await new Response(proc.stdout).text();

  if ((await proc.exited) !== 0) {
    throw new Error(`git ls-files failed in ${dir}`);
  }

  return out.split("\n").filter((file) => file !== "");
};

const checkWorkspace = async (claudeMd: string): Promise<Array<string>> => {
  const dir = path.join(ROOT, path.dirname(claudeMd));

  const [markdown, files] = await Promise.all([
    Bun.file(path.join(ROOT, claudeMd)).text(),
    gitFiles(dir),
  ]);

  return checkListings(claudeMd, markdown, files);
};

const main = async (): Promise<void> => {
  const claudeMds = await Array.fromAsync(
    new Bun.Glob("{apps,packages}/*/CLAUDE.md").scan({ cwd: ROOT }),
  );

  const problems = (await Promise.all(claudeMds.toSorted().map(checkWorkspace))).flat();

  if (problems.length > 0) {
    console.error(problems.join("\n"));
    process.exit(1);
  }

  console.log(`layout listings match the files in ${claudeMds.length} CLAUDE.md files`);
};

if (import.meta.main) {
  await main();
}
