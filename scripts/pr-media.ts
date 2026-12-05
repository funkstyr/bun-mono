#!/usr/bin/env bun
/**
 * `bun pr-media`: capture every @pr-media Playwright spec (apps/e2e) on a
 * phone in light and dark, turn each flow's recording into a GIF (with
 * ffmpeg), publish the set to the orphan `pr-media` branch under
 * `pr-<N>/<label>/`, and post or update one comment on PR #N showing it.
 * `bun pr-media:delete` removes a PR's folder (or every closed PR's).
 *
 * The logic is in pure, tested modules: pr-media-args.ts (CLI),
 * pr-media-files.ts (layout, URLs, GIF args, size cap) and
 * pr-media-comment.ts (the comment). This file is the git, gh and
 * Playwright I/O. Needs `gh` logged in with push access.
 */

import { mkdtemp, readdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";

import { PR_MEDIA_USAGE, PrMediaArgsError, parsePrMediaArgs } from "./pr-media-args";
import { prMediaComment, prMediaMarker } from "./pr-media-comment";
import {
  closedFolders,
  ffmpegMissing,
  gifArgs,
  groupMedia,
  MAX_SET_BYTES,
  mediaFolder,
  oversized,
  PR_MEDIA_BRANCH,
  prOfFolder,
} from "./pr-media-files";
import type { IssueState } from "./pr-media-files";

const E2E_DIR = resolve(import.meta.dir, "../apps/e2e");
const OUT_DIR = join(E2E_DIR, "pr-media-out");
const REMOTE_BRANCH = `origin/${PR_MEDIA_BRANCH}`;

class PrMediaError extends Error {}

async function run(
  cmd: ReadonlyArray<string>,
  options: { cwd?: string; env?: NodeJS.ProcessEnv } = {},
) {
  const proc = Bun.spawn([...cmd], { ...options, stdout: "inherit", stderr: "inherit" });

  if ((await proc.exited) !== 0) {
    throw new PrMediaError(`\`${cmd.join(" ")}\` failed`);
  }
}

async function output(cmd: ReadonlyArray<string>, cwd?: string): Promise<string> {
  const proc = Bun.spawn([...cmd], { cwd, stdout: "pipe", stderr: "inherit" });
  const text = await new Response(proc.stdout).text();

  if ((await proc.exited) !== 0) {
    throw new PrMediaError(`\`${cmd.join(" ")}\` failed`);
  }

  return text.trim();
}

async function filesUnder(dir: string): Promise<ReadonlyArray<string>> {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true }).catch(() => []);

  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)));
}

async function capture(grep: string | undefined): Promise<{ gifsMissing: boolean }> {
  const ffmpeg = Bun.which("ffmpeg");

  if (ffmpeg === null) {
    console.warn(`\n${ffmpegMissing(process.platform)}\n`);
  }

  // The rooms site and worker read workspace packages from their dist/.
  await run([
    "bunx",
    "turbo",
    "run",
    "build",
    "--filter=rooms-worker",
    "--filter=static^...",
    "--output-logs=errors-only",
  ]);

  await rm(OUT_DIR, { recursive: true, force: true });
  await run(["bunx", "playwright", "test", "-c", "playwright.pr-media.config.ts"], {
    cwd: E2E_DIR,
    env: { ...process.env, PR_MEDIA_DIR: OUT_DIR, PR_MEDIA_GREP: grep ?? "" },
  });

  if (ffmpeg === null) {
    return { gifsMissing: true };
  }

  const videos = (await filesUnder(OUT_DIR)).filter((file) => file.endsWith(".webm"));

  await Promise.all(
    videos.map((video) => {
      const input = join(OUT_DIR, video);

      return run([ffmpeg, ...gifArgs(input, input.replace(/\.webm$/, ".gif"))]);
    }),
  );

  return { gifsMissing: false };
}

async function remoteBranchExists(): Promise<boolean> {
  return (await output(["git", "ls-remote", "--heads", "origin", PR_MEDIA_BRANCH])) !== "";
}

const README = `# pr-media\n\nScreenshots and GIFs for pull requests, written by \`bun pr-media\` (scripts/pr-media.ts on main): one \`pr-<N>/<label>/\` folder per PR. Nothing here is built or deployed. \`bun pr-media:delete --closed\` removes closed PRs' folders.\n`;

// Checks out `pr-media` (or starts it, orphaned) in a temporary worktree,
// lets `edit` change it, then commits and pushes. Returns the pushed commit,
// or undefined when `edit` changed nothing.
async function commitToMediaBranch(
  message: string,
  edit: (dir: string) => Promise<void>,
): Promise<string | undefined> {
  const dir = await mkdtemp(join(tmpdir(), "pr-media-"));
  // The repo's git hooks (lefthook) are for source; this branch has none.
  const git = { env: { ...process.env, LEFTHOOK: "0" } };
  const exists = await remoteBranchExists();
  const orphan = `pr-media-new-${process.pid}`;

  if (exists) {
    await run(
      ["git", "fetch", "--quiet", "origin", `${PR_MEDIA_BRANCH}:refs/remotes/${REMOTE_BRANCH}`],
      git,
    );
    await run(["git", "worktree", "add", "--quiet", "--detach", dir, REMOTE_BRANCH], git);
  } else {
    await run(["git", "worktree", "add", "--quiet", "--detach", dir, "HEAD"], git);
    await run(["git", "checkout", "--quiet", "--orphan", orphan], { ...git, cwd: dir });
    await run(["git", "rm", "-rfq", "."], { ...git, cwd: dir });
    await Bun.write(join(dir, "README.md"), README);
  }

  try {
    await edit(dir);
    await run(["git", "add", "-A"], { ...git, cwd: dir });

    if ((await output(["git", "status", "--porcelain"], dir)) === "") {
      return undefined;
    }

    await run(["git", "commit", "--quiet", "--no-verify", "-m", message], { ...git, cwd: dir });
    await run(["git", "push", "--quiet", "origin", `HEAD:refs/heads/${PR_MEDIA_BRANCH}`], {
      ...git,
      cwd: dir,
    });

    return await output(["git", "rev-parse", "HEAD"], dir);
  } finally {
    await run(["git", "worktree", "remove", "--force", dir], git);

    if (!exists) {
      await run(["git", "branch", "--quiet", "-D", orphan], git);
    }
  }
}

async function repoName(): Promise<string> {
  return output(["gh", "repo", "view", "--json", "nameWithOwner", "--jq", ".nameWithOwner"]);
}

async function currentPr(): Promise<number> {
  const pr = Number(
    await output(["gh", "pr", "view", "--json", "number", "--jq", ".number"]).catch(() => ""),
  );

  if (!Number.isSafeInteger(pr) || pr <= 0) {
    throw new PrMediaError("This branch has no PR yet: open one first, or pass --pr <N>.");
  }

  return pr;
}

// Replaces the comment that starts with `marker`, or adds one; returns its URL.
async function upsertComment(
  repo: string,
  pr: number,
  marker: string,
  body: string,
): Promise<string> {
  const ids = await output([
    "gh",
    "api",
    "--paginate",
    `repos/${repo}/issues/${pr}/comments`,
    "--jq",
    `.[] | select(.body | startswith(${JSON.stringify(marker)})) | .id`,
  ]);

  const id = ids.split("\n").find((line) => line !== "");
  const input = join(await mkdtemp(join(tmpdir(), "pr-media-body-")), "body.json");

  await Bun.write(input, JSON.stringify({ body }));

  const endpoint =
    id === undefined
      ? ["-X", "POST", `repos/${repo}/issues/${pr}/comments`]
      : ["-X", "PATCH", `repos/${repo}/issues/comments/${id}`];

  return output(["gh", "api", ...endpoint, "--input", input, "--jq", ".html_url"]);
}

async function publish(pr: number, label: string, gifsMissing: boolean) {
  const files = await filesUnder(OUT_DIR);
  const flows = groupMedia(files);

  if (flows.length === 0) {
    throw new PrMediaError(`Nothing captured in ${OUT_DIR}: no @pr-media spec matched?`);
  }

  const sizes = await Promise.all(
    files.map(async (path) => ({ path, bytes: (await stat(join(OUT_DIR, path))).size })),
  );

  const tooBig = oversized(sizes, MAX_SET_BYTES);

  if (tooBig !== undefined) {
    throw new PrMediaError(tooBig);
  }

  const [repo, sourceSha] = await Promise.all([repoName(), output(["git", "rev-parse", "HEAD"])]);
  const folder = mediaFolder(pr, label);

  const mediaSha =
    (await commitToMediaBranch(`media: ${folder} from ${sourceSha.slice(0, 7)}`, async (dir) => {
      await rm(join(dir, folder), { recursive: true, force: true });
      await Promise.all(
        files.map((file) => Bun.write(join(dir, folder, file), Bun.file(join(OUT_DIR, file)))),
      );
    })) ?? (await output(["git", "rev-parse", REMOTE_BRANCH]));

  const body = prMediaComment({ label, repo, mediaSha, sourceSha, folder, flows, gifsMissing });

  console.log(`\nPosted: ${await upsertComment(repo, pr, prMediaMarker(label), body)}`);
}

async function foldersToDelete(only: number | undefined): Promise<ReadonlyArray<string>> {
  await run([
    "git",
    "fetch",
    "--quiet",
    "origin",
    `${PR_MEDIA_BRANCH}:refs/remotes/${REMOTE_BRANCH}`,
  ]);

  const folders = (await output(["git", "ls-tree", "-d", "--name-only", REMOTE_BRANCH])).split(
    "\n",
  );

  if (only !== undefined) {
    return folders.filter((folder) => prOfFolder(folder) === only);
  }

  const repo = await repoName();
  const prs = folders.flatMap((folder) => prOfFolder(folder) ?? []);

  const states = await Promise.all(
    prs.map(async (pr): Promise<[number, IssueState]> => {
      const state = await output(["gh", "api", `repos/${repo}/issues/${pr}`, "--jq", ".state"]);

      return [pr, state === "closed" ? "closed" : "open"];
    }),
  );

  return closedFolders(folders, new Map(states));
}

async function remove(only: number | undefined) {
  if (!(await remoteBranchExists())) {
    console.log(`No ${PR_MEDIA_BRANCH} branch yet: nothing to delete.`);

    return;
  }

  const folders = await foldersToDelete(only);

  if (folders.length === 0) {
    console.log("Nothing to delete.");

    return;
  }

  await commitToMediaBranch(`media: remove ${folders.join(", ")}`, async (dir) => {
    await Promise.all(
      folders.map((folder) => rm(join(dir, folder), { recursive: true, force: true })),
    );
  });

  console.log(`Deleted ${folders.join(", ")} from ${PR_MEDIA_BRANCH}.`);
}

async function main() {
  const args = parsePrMediaArgs(process.argv.slice(2));

  if (args.command === "help") {
    console.log(PR_MEDIA_USAGE);

    return;
  }

  if (args.command === "delete") {
    await remove("pr" in args ? args.pr : undefined);

    return;
  }

  // Resolve the PR before a minutes-long capture, so a missing one fails fast.
  const pr = args.publish ? (args.pr ?? (await currentPr())) : undefined;
  const { gifsMissing } = await capture(args.grep);

  if (pr === undefined) {
    console.log(`\nCaptured to ${OUT_DIR}.`);

    return;
  }

  await publish(pr, args.label, gifsMissing);
}

try {
  await main();
} catch (error) {
  if (error instanceof PrMediaArgsError) {
    console.error(`${error.message}\n\n${PR_MEDIA_USAGE}`);
    process.exit(1);
  }

  if (!(error instanceof PrMediaError)) {
    throw error;
  }

  console.error(error.message);
  process.exit(1);
}
