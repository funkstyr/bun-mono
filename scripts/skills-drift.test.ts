import { describe, expect, test } from "bun:test";

import { hashSkillFiles } from "./skill-hash";
import type { SkillFile } from "./skill-hash";
import { checkDrift, formatReport, parseSkillFiles } from "./skills-drift";
import type { TrackedSkill, Upstream } from "./skills-drift";

const OLD = "1111111111111111111111111111111111111111";
const HEAD = "2222222222222222222222222222222222222222";

const files = (body: string): Array<SkillFile> => [
  { path: "SKILL.md", content: new TextEncoder().encode(body) },
];

const vendored = {
  $comment: "ignored",
  version: 1,
  skills: {
    caveman: {
      status: "local-only",
      source: "mattpocock/skills",
      sourceType: "github",
      removedUpstreamIn: OLD,
      lastSkillPath: "skills/productivity/caveman/SKILL.md",
    },
    "grill-me": {
      status: "forked",
      source: "mattpocock/skills",
      sourceType: "github",
      commit: OLD,
      skillPath: "skills/productivity/grill-me/SKILL.md",
      computedHash: hashSkillFiles(files("grill")),
      alsoMergedFrom: [
        { skillPath: "skills/productivity/grilling/SKILL.md", computedHash: "a".repeat(64) },
      ],
    },
  },
};

const lock = {
  version: 2,
  skills: {
    "modern-web-guidance": {
      commit: OLD,
      computedHash: hashSkillFiles(files("web")),
      skillPath: "skills/modern-web-guidance/SKILL.md",
      source: "GoogleChrome/modern-web-guidance",
      sourceType: "github",
    },
  },
};

const texts = { vendored: JSON.stringify(vendored), lock: JSON.stringify(lock) };

// An upstream at HEAD holding `folders` (keyed `source:dir`), counting calls.
const fakeUpstream = (folders: Record<string, Array<SkillFile>>) => {
  const folder: Array<string> = [];
  const calls = { head: 0, folder };

  const upstream: Upstream = {
    head: async () => {
      calls.head += 1;

      return HEAD;
    },
    folder: async (source, dir, ref) => {
      calls.folder.push(`${source}:${dir}@${ref}`);

      return folders[`${source}:${dir}`];
    },
  };

  return { upstream, calls };
};

describe("parseSkillFiles", () => {
  test("tracks forked, merged-from and lock entries by folder, and lists local-only ones", () => {
    const { tracked, localOnly } = parseSkillFiles(texts);

    expect(tracked.map((skill) => [skill.name, skill.file, skill.dir])).toEqual([
      ["grill-me", "skills-vendored.json", "skills/productivity/grill-me"],
      ["grill-me", "skills-vendored.json", "skills/productivity/grilling"],
      ["modern-web-guidance", "skills-lock.json", "skills/modern-web-guidance"],
    ]);
    expect(tracked[1]?.commit).toBe(OLD);
    expect(localOnly).toEqual([{ name: "caveman", source: "mattpocock/skills" }]);
  });

  test("throws, naming the file, when either one is malformed", () => {
    const { computedHash: _dropped, ...noHash } = lock.skills["modern-web-guidance"];
    const lockWithoutHash = JSON.stringify({ ...lock, skills: { x: noHash } });
    const badStatus = JSON.stringify({ version: 1, skills: { x: { status: "?" } } });

    expect(() => parseSkillFiles({ ...texts, lock: lockWithoutHash })).toThrow(
      /skills-lock\.json is malformed/,
    );
    expect(() => parseSkillFiles({ ...texts, vendored: badStatus })).toThrow(
      /skills-vendored\.json is malformed/,
    );
    expect(() => parseSkillFiles({ ...texts, lock: "{ not json" })).toThrow(
      /skills-lock\.json is malformed/,
    );
  });
});

describe("checkDrift", () => {
  const { tracked } = parseSkillFiles(texts);

  test("reports current, drifted and missing folders against upstream HEAD", async () => {
    const { upstream } = fakeUpstream({
      "mattpocock/skills:skills/productivity/grill-me": files("grill"),
      "GoogleChrome/modern-web-guidance:skills/modern-web-guidance": files("web, edited"),
    });

    const results = await checkDrift(tracked, upstream);

    expect(results.map((r) => [r.skill.dir, r.status])).toEqual([
      ["skills/productivity/grill-me", "current"],
      ["skills/productivity/grilling", "missing"],
      ["skills/modern-web-guidance", "drifted"],
    ]);
    expect(results[2]).toMatchObject({
      head: HEAD,
      compareUrl: `https://github.com/GoogleChrome/modern-web-guidance/compare/${OLD}...${HEAD}`,
    });
  });

  test("resolves HEAD once per repo and fetches each folder once, at that commit", async () => {
    const twice: Array<TrackedSkill> = [...tracked, ...tracked.slice(0, 1)];
    const { upstream, calls } = fakeUpstream({});

    await checkDrift(twice, upstream);

    expect(calls.head).toBe(2);
    expect(calls.folder).toHaveLength(3);
    expect(calls.folder.every((call) => call.endsWith(`@${HEAD}`))).toBe(true);
  });
});

describe("checkDrift when GitHub fails", () => {
  test("reports the skills it couldn't reach instead of throwing", async () => {
    const { tracked } = parseSkillFiles(texts);

    const upstream: Upstream = {
      head: async (source) => {
        if (source === "GoogleChrome/modern-web-guidance") {
          throw new Error("gh api failed: HTTP 502");
        }

        return HEAD;
      },
      folder: async () => files("grill"),
    };

    const results = await checkDrift(tracked, upstream);

    expect(results.map((r) => r.status)).toEqual(["current", "drifted", "unreachable"]);
    expect(formatReport(results, [])).toContain(
      "Couldn't check:\n  modern-web-guidance (skills-lock.json) GoogleChrome/modern-web-guidance/skills/modern-web-guidance\n    gh api failed: HTTP 502",
    );
  });
});

describe("formatReport", () => {
  test("lists drift with a compare link, missing paths and unchecked local-only skills", async () => {
    const { tracked, localOnly } = parseSkillFiles(texts);

    const { upstream } = fakeUpstream({
      "mattpocock/skills:skills/productivity/grill-me": files("grill"),
      "GoogleChrome/modern-web-guidance:skills/modern-web-guidance": files("new"),
    });

    const report = formatReport(await checkDrift(tracked, upstream), localOnly);

    expect(report).toContain("1 current, 1 drifted, 1 missing upstream");
    expect(report).toContain(
      `modern-web-guidance (skills-lock.json) GoogleChrome/modern-web-guidance/skills/modern-web-guidance`,
    );
    expect(report).toContain(`compare/${OLD}...${HEAD}`);
    expect(report).toContain(
      "grill-me (skills-vendored.json) mattpocock/skills/skills/productivity/grilling",
    );
    expect(report).toContain("local-only, not checked: caveman");
  });

  test("says so when everything is current", () => {
    expect(formatReport([], [])).toBe("0 current, 0 drifted, 0 missing upstream");
  });
});
