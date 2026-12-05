#!/usr/bin/env bun
/**
 * Report which pinned skills moved upstream: every folder recorded in
 * skills-vendored.json and skills-lock.json is fetched at its repo's HEAD
 * through `gh api`, hashed the way the skills CLI does, and compared with the
 * recorded `computedHash`. Drift prints a compare link; a folder gone from
 * HEAD is listed too.
 *
 *   bun check:skills
 *
 * Reports only: exits 0 on drift (upstream moving isn't our failure), 1 only
 * when either file is malformed. Needs network and a `gh` login, so it isn't
 * part of `bun check`.
 */
import path from "node:path";
import { z } from "zod";

import { isExcludedPath } from "./skill-hash";
import type { SkillFile } from "./skill-hash";
import { checkDrift, formatReport, parseSkillFiles } from "./skills-drift";
import type { PinnedSkills } from "./skills-drift";

const ROOT = path.resolve(import.meta.dir, "..");

// Every `gh api` call shares one limit, so a big folder can't spawn hundreds.
const GH_CONCURRENCY = 8;

class NotFound extends Error {}

// Wraps tasks so at most `limit` run at once; the rest queue in call order.
const limiter = (limit: number) => {
  let active = 0;
  const waiting: Array<() => void> = [];

  return async <T>(task: () => Promise<T>): Promise<T> => {
    if (active >= limit) {
      await new Promise<void>((resolve) => {
        waiting.push(resolve);
      });
    }

    active += 1;

    try {
      return await task();
    } finally {
      active -= 1;
      waiting.shift()?.();
    }
  };
};

const limited = limiter(GH_CONCURRENCY);

const ghOnce = async (args: Array<string>): Promise<Uint8Array> => {
  const proc = Bun.spawn(["gh", "api", ...args], { stdout: "pipe", stderr: "pipe" });

  const [out, err, code] = await Promise.all([
    new Response(proc.stdout).bytes(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);

  if (code !== 0) {
    const Failure = /HTTP 404/.test(err) ? NotFound : Error;

    throw new Failure(`gh api ${args[0] ?? ""} failed: ${err.trim()}`);
  }

  return out;
};

const gh = (args: Array<string>): Promise<Uint8Array> => limited(() => ghOnce(args));

const ghJson = async <T>(schema: z.ZodType<T>, endpoint: string): Promise<T> =>
  schema.parse(JSON.parse(new TextDecoder().decode(await gh([endpoint]))));

const commitSchema = z.object({ sha: z.string() });

const treeSchema = z.object({
  truncated: z.boolean(),
  tree: z.array(
    z.object({ path: z.string(), mode: z.string(), type: z.string(), sha: z.string() }),
  ),
});

type Tree = z.infer<typeof treeSchema>;

// The folder's tree at `ref`, or undefined when it doesn't exist there.
const fetchTree = async (source: string, dir: string, ref: string): Promise<Tree | undefined> => {
  try {
    return await ghJson(treeSchema, `repos/${source}/git/trees/${ref}:${dir}?recursive=1`);
  } catch (error) {
    if (error instanceof NotFound) {
      return undefined;
    }

    throw error;
  }
};

// The folder's tree at `ref`, then each blob's raw bytes. Symlinks (mode
// 120000) are left out: the CLI would follow them, so a skill that uses one
// reports as drifted every time.
const fetchFolder = async (
  source: string,
  dir: string,
  ref: string,
): Promise<Array<SkillFile> | undefined> => {
  const tree = await fetchTree(source, dir, ref);

  if (tree === undefined) {
    return undefined;
  }

  if (tree.truncated) {
    throw new Error(`${source}/${dir}: GitHub truncated the tree; too large to hash`);
  }

  const blobs = tree.tree.filter(
    (entry) => entry.type === "blob" && entry.mode !== "120000" && !isExcludedPath(entry.path),
  );

  const raw = ["-H", "Accept: application/vnd.github.raw"];

  return Promise.all(
    blobs.map(async (blob) => ({
      path: blob.path,
      content: await gh([`repos/${source}/git/blobs/${blob.sha}`, ...raw]),
    })),
  );
};

const readPinned = async (): Promise<PinnedSkills> => {
  const [vendored, lock] = await Promise.all([
    Bun.file(path.join(ROOT, "skills-vendored.json")).text(),
    Bun.file(path.join(ROOT, "skills-lock.json")).text(),
  ]);

  return parseSkillFiles({ vendored, lock });
};

const main = async (): Promise<void> => {
  let pinned: PinnedSkills;

  try {
    pinned = await readPinned();
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }

  const results = await checkDrift(pinned.tracked, {
    head: async (source) => (await ghJson(commitSchema, `repos/${source}/commits/HEAD`)).sha,
    folder: fetchFolder,
  });

  console.log(formatReport(results, pinned.localOnly));
};

if (import.meta.main) {
  await main();
}
