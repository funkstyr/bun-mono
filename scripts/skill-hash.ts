/**
 * The skills CLI's folder hash: `computedHash` (v2) in skills-lock.json and
 * skills-vendored.json. A port of `hashSkillFiles` in vercel-labs/skills
 * (src/skills/hash.ts); change it only if upstream bumps the lock version.
 */
import { createHash } from "node:crypto";

export type SkillFile = {
  /** Path relative to the skill folder, `/`-separated. */
  path: string;
  content: Uint8Array;
};

const EXCLUDED_FILES = new Set(["metadata.json"]);
const EXCLUDED_DIRS = new Set([".git", "__pycache__", "__pypackages__"]);

const CR = 13;
const LF = 10;

// Whether the installer leaves out `relativePath`: a metadata.json anywhere,
// or anything under a .git / __pycache__ / __pypackages__ folder.
export const isExcludedPath = (relativePath: string): boolean => {
  const parts = relativePath.split(/[\\/]/).filter(Boolean);

  return parts.some(
    (part, index) =>
      EXCLUDED_FILES.has(part) || (index < parts.length - 1 && EXCLUDED_DIRS.has(part)),
  );
};

// A file is text when it has no NUL byte; text files get CRLF replaced by LF.
const normalizeLineEndings = (content: Uint8Array): Uint8Array => {
  if (content.includes(0)) {
    return content;
  }

  const out: Array<number> = [];

  for (let i = 0; i < content.length; i += 1) {
    const byte = content[i] ?? 0;

    if (byte !== CR || content[i + 1] !== LF) {
      out.push(byte);
    }
  }

  return out.length === content.length ? content : Uint8Array.from(out);
};

const compareBytes = (a: Uint8Array, b: Uint8Array): number => Buffer.compare(a, b);

// Sorted by the UTF-8 bytes of their paths, each framed as
// `path NUL length NUL content`, all through one SHA-256.
export const hashSkillFiles = (files: ReadonlyArray<SkillFile>): string => {
  const encoder = new TextEncoder();

  const entries = files
    .map((file) => ({
      path: encoder.encode(file.path.split("\\").join("/")),
      content: normalizeLineEndings(file.content),
    }))
    .toSorted((a, b) => compareBytes(a.path, b.path));

  const hash = createHash("sha256");

  for (const { path, content } of entries) {
    hash.update(path);
    hash.update("\0");
    hash.update(String(content.length));
    hash.update("\0");
    hash.update(content);
  }

  return hash.digest("hex");
};
