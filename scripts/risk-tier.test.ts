import { describe, expect, test } from "bun:test";

import { parseNumstat, riskTier } from "./risk-tier";

const change = (file: string, lines = 10) => ({ file, lines });

describe("parseNumstat", () => {
  test("adds each file's added and deleted lines, counting a binary file as 0", () => {
    expect(parseNumstat("12\t3\tscripts/a.ts\n-\t-\tlogo.png\n\n")).toEqual([
      { file: "scripts/a.ts", lines: 15 },
      { file: "logo.png", lines: 0 },
    ]);
  });
});

describe("riskTier", () => {
  test("is low for tests, docs and repo tooling only", () => {
    expect(
      riskTier([
        change("packages/royalty/src/engine.test.ts", 300),
        change("apps/e2e/tests/royalty.spec.ts"),
        change("docs/adr/0014-x.md"),
        change("scripts/bundle-size.ts"),
        change("oxlint.config.ts"),
      ]),
    ).toEqual({ tier: "low", reason: "only tests, docs or tooling" });
  });

  test("is medium for app code, naming UI and counting lines without tests or docs", () => {
    expect(
      riskTier([
        change("packages/royalty/src/hand/fan-hand.tsx", 400),
        change("packages/royalty/src/hand/fan-layout.ts", 52),
        change("packages/royalty/src/hand/fan-layout.test.ts", 200),
        change("packages/royalty/CLAUDE.md", 5),
      ]),
    ).toEqual({ tier: "medium", reason: "UI, 452 non-test lines" });

    expect(riskTier([change("packages/royalty/src/bot.ts", 40)])).toEqual({
      tier: "medium",
      reason: "40 non-test lines",
    });
  });

  test("is high when it touches a high-risk path, naming the area and the file", () => {
    expect(
      riskTier([
        change("scripts/quality-summary.ts"),
        change(".github/workflows/ci.yml"),
        change("apps/web/Dockerfile"),
      ]),
    ).toEqual({
      tier: "high",
      reason: "deploy, hosting or env config: .github/workflows/ci.yml and 1 more",
    });

    expect(riskTier([change("packages/db/src/schema/auth.ts", 2)]).reason).toBe(
      "database schema or migrations: packages/db/src/schema/auth.ts",
    );
    expect(riskTier([change("packages/royalty/src/session-codec.ts")]).tier).toBe("high");
    expect(riskTier([change("apps/static/wrangler.jsonc")]).tier).toBe("high");
  });

  test("leaves a test file under a high-risk path alone", () => {
    expect(riskTier([change("packages/room-server/src/origin.test.ts")]).tier).toBe("low");
  });

  test("is high past 800 non-test lines", () => {
    expect(
      riskTier([
        change("packages/royalty/src/engine.ts", 801),
        change("packages/royalty/src/engine.test.ts", 2000),
      ]),
    ).toEqual({ tier: "high", reason: "801 non-test lines, over 800" });

    expect(riskTier([change("packages/royalty/src/engine.ts", 800)]).tier).toBe("medium");
  });

  test("is low with nothing changed", () => {
    expect(riskTier([])).toEqual({ tier: "low", reason: "no changes" });
  });
});
