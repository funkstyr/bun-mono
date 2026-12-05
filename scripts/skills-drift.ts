/**
 * Drift between the skills this repo pins and their upstream folders at HEAD.
 *
 * Both skills-vendored.json (repo-owned copies) and skills-lock.json (CLI
 * managed) record, per skill, an upstream repo, folder, commit and that
 * folder's `computedHash`. A skill has drifted when its folder at HEAD hashes
 * differently: hashes, not commits, since unrelated commits move HEAD too.
 */
import path from "node:path";
import { z } from "zod";

import { hashSkillFiles } from "./skill-hash";
import type { SkillFile } from "./skill-hash";

type SkillsFile = "skills-vendored.json" | "skills-lock.json";

export type TrackedSkill = {
  name: string;
  file: SkillsFile;
  source: string;
  dir: string;
  commit: string;
  computedHash: string;
};

export type LocalOnlySkill = { name: string; source: string };

// The raw contents of skills-vendored.json and skills-lock.json.
export type SkillsFileTexts = { vendored: string; lock: string };

export type PinnedSkills = { tracked: Array<TrackedSkill>; localOnly: Array<LocalOnlySkill> };

export type DriftResult =
  | {
      skill: TrackedSkill;
      status: "current" | "drifted" | "missing";
      head: string;
      compareUrl: string;
    }
  | { skill: TrackedSkill; status: "unreachable"; error: string };

// What the checker needs from GitHub: a repo's HEAD commit, and a folder's
// files at a commit (undefined when the folder doesn't exist there).
export type Upstream = {
  head: (source: string) => Promise<string>;
  folder: (source: string, dir: string, ref: string) => Promise<Array<SkillFile> | undefined>;
};

const sha = z.string().regex(/^[0-9a-f]{40}$/);
const hash = z.string().regex(/^[0-9a-f]{64}$/);
const source = z.string().regex(/^[\w.-]+\/[\w.-]+$/);
const skillPath = z.string().regex(/(^|\/)SKILL\.md$/);

const forkedSchema = z.object({
  status: z.literal("forked"),
  source,
  commit: sha,
  skillPath,
  computedHash: hash,
  alsoMergedFrom: z.array(z.object({ skillPath, computedHash: hash })).optional(),
});

const vendoredSchema = z.object({
  version: z.literal(1),
  skills: z.record(
    z.string(),
    z.discriminatedUnion("status", [
      forkedSchema,
      z.object({ status: z.literal("local-only"), source }),
    ]),
  ),
});

const lockSchema = z.object({
  version: z.number(),
  skills: z.record(z.string(), z.object({ source, commit: sha, skillPath, computedHash: hash })),
});

// JSON.parse, then the schema; either failing names the file.
const parse = <T>(schema: z.ZodType<T>, file: SkillsFile, text: string): T => {
  let json: unknown;

  try {
    json = JSON.parse(text);
  } catch (error) {
    throw new Error(`${file} is malformed: ${String(error)}`, { cause: error });
  }

  const result = schema.safeParse(json);

  if (!result.success) {
    throw new Error(`${file} is malformed:\n${z.prettifyError(result.error)}`);
  }

  return result.data;
};

const folderOf = (skillMd: string): string => path.posix.dirname(skillMd);

// Every folder to check, in file order, plus the local-only skills (nothing
// upstream to compare). Throws when either file isn't JSON or doesn't match its
// schema.
export const parseSkillFiles = (texts: SkillsFileTexts): PinnedSkills => {
  const vendored = parse(vendoredSchema, "skills-vendored.json", texts.vendored);
  const lock = parse(lockSchema, "skills-lock.json", texts.lock);

  const tracked: Array<TrackedSkill> = [];
  const localOnly: Array<LocalOnlySkill> = [];

  for (const [name, entry] of Object.entries(vendored.skills)) {
    if (entry.status === "local-only") {
      localOnly.push({ name, source: entry.source });
      continue;
    }

    const file = "skills-vendored.json";
    const base = { name, file, source: entry.source, commit: entry.commit } as const;

    tracked.push({ ...base, dir: folderOf(entry.skillPath), computedHash: entry.computedHash });

    for (const merged of entry.alsoMergedFrom ?? []) {
      tracked.push({ ...base, dir: folderOf(merged.skillPath), computedHash: merged.computedHash });
    }
  }

  for (const [name, entry] of Object.entries(lock.skills)) {
    tracked.push({
      name,
      file: "skills-lock.json",
      source: entry.source,
      commit: entry.commit,
      dir: folderOf(entry.skillPath),
      computedHash: entry.computedHash,
    });
  }

  return { tracked, localOnly };
};

const memo = <T>(load: (key: string) => Promise<T>): ((key: string) => Promise<T>) => {
  const cache = new Map<string, Promise<T>>();

  return (key) => {
    const hit = cache.get(key) ?? load(key);

    cache.set(key, hit);

    return hit;
  };
};

// Hashes each skill's folder at its repo's HEAD. Each repo's HEAD is resolved
// once and each folder fetched once, however many entries share them. A
// GitHub failure marks the skills it affects unreachable rather than throwing.
export const checkDrift = async (
  skills: ReadonlyArray<TrackedSkill>,
  upstream: Upstream,
): Promise<Array<DriftResult>> => {
  const head = memo((repo) => upstream.head(repo));

  const folderHash = memo(async (key) => {
    const [repo = "", dir = "", ref = ""] = key.split("\0");
    const files = await upstream.folder(repo, dir, ref);

    return files === undefined ? undefined : hashSkillFiles(files);
  });

  return Promise.all(
    skills.map(async (skill): Promise<DriftResult> => {
      let headSha: string;
      let current: string | undefined;

      try {
        headSha = await head(skill.source);
        current = await folderHash([skill.source, skill.dir, headSha].join("\0"));
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);

        return { skill, status: "unreachable", error: message };
      }

      const status =
        current === undefined ? "missing" : current === skill.computedHash ? "current" : "drifted";

      return {
        skill,
        status,
        head: headSha,
        compareUrl: `https://github.com/${skill.source}/compare/${skill.commit}...${headSha}`,
      };
    }),
  );
};

const label = ({ skill }: DriftResult): string =>
  `${skill.name} (${skill.file}) ${skill.source}/${skill.dir}`;

export const formatReport = (
  results: ReadonlyArray<DriftResult>,
  localOnly: ReadonlyArray<LocalOnlySkill>,
): string => {
  const missing = results.filter((r) => r.status === "missing");
  const current = results.filter((r) => r.status === "current");

  const drifted = results.flatMap((r) =>
    r.status === "drifted" ? [`  ${label(r)}\n    ${r.compareUrl}`] : [],
  );

  const unreachable = results.flatMap((r) =>
    r.status === "unreachable" ? [`  ${label(r)}\n    ${r.error}`] : [],
  );

  const lines = [
    `${current.length} current, ${drifted.length} drifted, ${missing.length} missing upstream`,
  ];

  if (drifted.length > 0) {
    lines.push("", "Moved upstream since the recorded commit:", ...drifted);
  }

  if (missing.length > 0) {
    lines.push(
      "",
      "Folder no longer exists upstream at HEAD:",
      ...missing.map((r) => `  ${label(r)}\n    last seen at ${r.skill.commit}`),
    );
  }

  if (unreachable.length > 0) {
    lines.push("", "Couldn't check:", ...unreachable);
  }

  if (localOnly.length > 0) {
    lines.push("", `local-only, not checked: ${localOnly.map((s) => s.name).join(", ")}`);
  }

  return lines.join("\n");
};
