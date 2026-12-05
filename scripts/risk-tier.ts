// A PR's risk tier, as docs/agents/automerge.md defines it, from the files it
// changes and their line counts (`git diff --numstat`). The quality report
// shows it beside the result; it fails nothing. This file is the one list of
// high-risk paths: the doc links here instead of repeating it.

export type Tier = "low" | "medium" | "high";

export type FileChange = { file: string; lines: number };

export type RiskTier = { tier: Tier; reason: string };

/** Changes to any of these make a PR high risk (test files under them don't). */
export const HIGH_RISK_PATHS: ReadonlyArray<{ area: string; patterns: ReadonlyArray<string> }> = [
  {
    area: "authentication or sessions",
    patterns: [
      "packages/auth/**",
      "packages/api/src/routers/account.ts",
      "packages/api/src/lib/**",
      "apps/web/src/middleware/**",
    ],
  },
  { area: "database schema or migrations", patterns: ["packages/db/**"] },
  {
    area: "Room protocol or Room state",
    patterns: [
      "packages/room-protocol/**",
      "packages/room-server/**",
      "apps/rooms-worker/src/{room-store,room-object,lobby-object,room-loader,event-log}.ts",
    ],
  },
  {
    area: "saves, archives or analytics",
    patterns: [
      "**/session-codec.ts",
      "packages/local-store/**",
      "packages/*/src/{storage,legacy-storage}.ts",
      "packages/idle-rpg/src/store/**",
      "**/game-archive.ts",
      "apps/server/src/royalty-archive-sink.ts",
      "apps/rooms-worker/src/analytics-writer.ts",
      "packages/royalty/src/room-signals.ts",
    ],
  },
  {
    area: "deploy, hosting or env config",
    patterns: [
      "**/wrangler.*",
      "**/Dockerfile",
      "docker-compose.yml",
      ".github/workflows/**",
      ".github/actions/**",
      "packages/env/**",
    ],
  },
  {
    area: "security-sensitive code",
    patterns: ["apps/server/src/index.ts", "apps/rooms-worker/src/{worker,routes}.ts"],
  },
  {
    area: "the app shell or routing",
    patterns: [
      "packages/game-shell/src/{app-shell,nav-header}.tsx",
      "apps/*/src/router.tsx",
      "apps/*/src/routes/__root.tsx",
    ],
  },
];

/** More changed lines than this, tests, e2e specs and docs aside, is high risk. */
export const MAX_LINES = 800;

const TESTS_AND_DOCS = [
  "**/*.{test,spec}.{ts,tsx}",
  "**/{test,tests,test-bun,__tests__,fixtures,testing}/**",
  "apps/e2e/**",
  "docs/**",
  "**/*.md",
];

/** Repo tooling outside the shipped apps, which `bun check` exercises. */
const TOOLING = [
  "scripts/**",
  "tools/**",
  ".claude/**",
  ".agents/**",
  ".github/ISSUE_TEMPLATE/**",
  "oxlint.config.ts",
  ".oxfmtrc.json",
  "knip.jsonc",
  "lefthook.yml",
  "{coverage-policy,coverage-baseline,audit-ignore}.json",
];

const matcher = (patterns: ReadonlyArray<string>) => {
  const globs = patterns.map((p) => new Bun.Glob(p));

  return (file: string): boolean => globs.some((glob) => glob.match(file));
};

const isTestOrDoc = matcher(TESTS_AND_DOCS);
const isTooling = matcher(TOOLING);

const HIGH_RISK = HIGH_RISK_PATHS.map(({ area, patterns }) => ({
  area,
  matches: matcher(patterns),
}));

const count = (n: string): number => (n === "-" ? 0 : Number(n));

/** Parses `git diff --numstat --no-renames`; binary files count as 0 lines. */
export function parseNumstat(text: string): Array<FileChange> {
  return text
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => {
      const [added = "-", deleted = "-", ...path] = line.split("\t");

      return { file: path.join("\t"), lines: count(added) + count(deleted) };
    });
}

function highRiskReason(files: ReadonlyArray<string>): string | undefined {
  for (const { area, matches } of HIGH_RISK) {
    const hits = files.filter((file) => !isTestOrDoc(file) && matches(file));
    const [first] = hits;

    if (first !== undefined) {
      const more = hits.length > 1 ? ` and ${hits.length - 1} more` : "";

      return `${area}: ${first}${more}`;
    }
  }

  return undefined;
}

const lines = (n: number): string => `${n.toLocaleString("en-US")} non-test lines`;

export function riskTier(changes: ReadonlyArray<FileChange>): RiskTier {
  if (changes.length === 0) {
    return { tier: "low", reason: "no changes" };
  }

  const files = changes.map((c) => c.file);
  const highRisk = highRiskReason(files);

  if (highRisk !== undefined) {
    return { tier: "high", reason: highRisk };
  }

  const counted = changes.filter((c) => !isTestOrDoc(c.file));
  const total = counted.reduce((sum, c) => sum + c.lines, 0);

  if (total > MAX_LINES) {
    return { tier: "high", reason: `${lines(total)}, over ${MAX_LINES}` };
  }

  if (counted.every((c) => isTooling(c.file))) {
    return { tier: "low", reason: "only tests, docs or tooling" };
  }

  const ui = counted.some((c) => /\.(?:tsx|css)$/.test(c.file));

  return { tier: "medium", reason: ui ? `UI, ${lines(total)}` : lines(total) };
}
