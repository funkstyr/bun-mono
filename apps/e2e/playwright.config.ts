import { defineConfig, devices } from "@playwright/test";

import { e2ePorts } from "./ports";
import { roomsStack, ROOMS_SITE_URL } from "./rooms-stack";
import { webStack, WEB_URL } from "./web-stack";

// Every port comes from ports.ts, one set per checkout, and no server is
// ever reused (`reuseExistingServer: false`, strict ports): a busy port fails
// the run instead of testing another checkout's build.
const STATIC_URL = `http://localhost:${e2ePorts.static}/projects/`;

// CI splits the suite across parallel jobs: E2E_SHARD="2/3" runs the second
// third. Unset, the whole suite runs.
const shardMatch = /^(\d+)\/(\d+)$/.exec(process.env["E2E_SHARD"] ?? "");
const shard = shardMatch ? { current: Number(shardMatch[1]), total: Number(shardMatch[2]) } : null;

export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  // Specs use their own Rooms and users, so they run side by side. CI sets
  // E2E_WORKERS per shard (the runner also hosts every server the specs use).
  workers: process.env.CI ? Number(process.env["E2E_WORKERS"] ?? 2) : undefined,
  shard,
  // In CI also JSON, for the failed and flaky tests in the PR quality report
  // (scripts/e2e-report.ts).
  reporter: process.env.CI
    ? [
        ["html", { open: "never" }],
        ["json", { outputFile: "playwright-results.json" }],
      ]
    : "html",
  testIsolation: true,
  // `bun pr-media` captures these (playwright.pr-media.config.ts); the suite skips them.
  grepInvert: /@pr-media/,
  // Fails the run on CommonJS evaluated as ESM in the web dev server's SSR.
  globalTeardown: "./web-dev-log.ts",
  use: {
    baseURL: STATIC_URL,
    trace: "on-first-retry",
    // Specs run with motion off, so nothing waits on an animation. A spec that
    // tests motion opts out: `test.use({ reducedMotion: "no-preference" })`.
    reducedMotion: "reduce",
  },
  projects: [
    {
      name: "chromium",
      testIgnore: ["rooms/**", "phone/**", "pr-media/**"],
      use: { ...devices["Desktop Chrome"] },
    },
    // A 375px-wide touch phone (coarse pointer, so core-ui's 44px targets apply) in Chromium.
    {
      name: "phone",
      testMatch: "phone/**/*.spec.ts",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 375, height: 740 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
      },
    },
    {
      name: "rooms",
      testMatch: "rooms/**/*.spec.ts",
      use: {
        ...devices["Desktop Chrome"],
        baseURL: ROOMS_SITE_URL,
      },
    },
    {
      name: "web",
      testDir: "./web-tests",
      use: { ...devices["Desktop Chrome"], baseURL: WEB_URL },
    },
  ],
  webServer: [
    {
      command: `bun --cwd=../static run serve --port ${e2ePorts.static} --strictPort`,
      url: STATIC_URL,
      reuseExistingServer: false,
    },
    ...roomsStack,
    ...webStack,
  ],
});
