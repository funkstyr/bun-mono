import { describe, expect, test } from "bun:test";
import { readdir } from "node:fs/promises";
import path from "node:path";

import { hashSkillFiles, isExcludedPath } from "./skill-hash";
import type { SkillFile } from "./skill-hash";
import { parseSkillFiles } from "./skills-drift";

const ROOT = path.resolve(import.meta.dir, "..");

// The installed copy of a skills-lock.json entry: what the skills CLI wrote
// to .agents/skills/<name>, byte for byte the upstream folder it hashed.
const readInstalled = async (name: string): Promise<Array<SkillFile>> => {
  const dir = path.join(ROOT, ".agents/skills", name);
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });

  const files = entries.filter((entry) => entry.isFile());

  return Promise.all(
    files.map(async (entry) => {
      const full = path.join(entry.parentPath, entry.name);

      return {
        path: path.relative(dir, full).split(path.sep).join("/"),
        content: new Uint8Array(await Bun.file(full).arrayBuffer()),
      };
    }),
  );
};

const text = (value: string): Uint8Array => new TextEncoder().encode(value);

describe("hashSkillFiles", () => {
  test("reproduces every computedHash recorded in skills-lock.json", async () => {
    const { tracked } = parseSkillFiles({
      vendored: await Bun.file(path.join(ROOT, "skills-vendored.json")).text(),
      lock: await Bun.file(path.join(ROOT, "skills-lock.json")).text(),
    });

    const locked = tracked.filter((skill) => skill.file === "skills-lock.json");

    expect(locked.length).toBeGreaterThan(0);

    const hashed = await Promise.all(
      locked.map(async ({ name }) => {
        const files = (await readInstalled(name)).filter((file) => !isExcludedPath(file.path));

        return { name, hash: hashSkillFiles(files) };
      }),
    );

    expect(hashed).toEqual(locked.map(({ name, computedHash }) => ({ name, hash: computedHash })));
  });

  test("doesn't depend on the order files arrive in", () => {
    const a = { path: "a.md", content: text("a") };
    const b = { path: "refs/b.md", content: text("b") };

    expect(hashSkillFiles([a, b])).toBe(hashSkillFiles([b, a]));
  });

  test("treats CRLF text as LF, but leaves binary files alone", () => {
    const lf = hashSkillFiles([{ path: "SKILL.md", content: text("one\ntwo\n") }]);
    const crlf = hashSkillFiles([{ path: "SKILL.md", content: text("one\r\ntwo\r\n") }]);

    expect(crlf).toBe(lf);

    const binaryCrlf = Uint8Array.of(0, 13, 10);
    const binaryLf = Uint8Array.of(0, 10);

    expect(hashSkillFiles([{ path: "x.bin", content: binaryCrlf }])).not.toBe(
      hashSkillFiles([{ path: "x.bin", content: binaryLf }]),
    );
  });

  test("frames each file, so moving bytes between files changes the hash", () => {
    const split = [
      { path: "a", content: text("xy") },
      { path: "b", content: text("") },
    ];

    const moved = [
      { path: "a", content: text("x") },
      { path: "b", content: text("y") },
    ];

    expect(hashSkillFiles(split)).not.toBe(hashSkillFiles(moved));
  });
});

describe("isExcludedPath", () => {
  test("leaves out metadata.json and files under .git or __pycache__", () => {
    expect(isExcludedPath("metadata.json")).toBe(true);
    expect(isExcludedPath("refs/metadata.json")).toBe(true);
    expect(isExcludedPath(".git/config")).toBe(true);
    expect(isExcludedPath("lib/__pycache__/x.pyc")).toBe(true);
  });

  test("keeps everything else, including files merely named like an excluded folder", () => {
    expect(isExcludedPath("SKILL.md")).toBe(false);
    expect(isExcludedPath("refs/.git")).toBe(false);
  });
});
