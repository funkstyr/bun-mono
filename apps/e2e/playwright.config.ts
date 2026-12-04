import { defineConfig, devices } from "@playwright/test";

import { e2ePorts } from "./ports";
import { webStack, WEB_URL } from "./web-stack";

// Every port comes from ports.ts, one set per checkout, and no server is
// ever reused (`reuseExistingServer: false`, strict ports): a busy port fails
// the run instead of testing another checkout's build.
const STATIC_URL = `http://localhost:${e2ePorts.static}/projects/`;

// Multiplayer specs (tests/rooms) play guest Rooms against a local
// rooms-worker. Both servers for them are local-only: the worker runs in
// wrangler's local runtime, and the static bundle for these specs is built
// with VITE_ROOM_HOST pointing at it, never at the deployed worker.
const ROOMS_WORKER_URL = `http://localhost:${e2ePorts.roomsWorker}`;
const ROOMS_SITE_URL = `http://localhost:${e2ePorts.roomsSite}/projects/`;
const ROOMS_SITE_ORIGIN = new URL(ROOMS_SITE_URL).origin;

const inspectorFlag =
  e2ePorts.inspector === undefined ? "" : ` --inspector-port ${e2ePorts.inspector}`;

export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  // Two in CI: specs use their own Rooms and users, so they run side by side.
  workers: process.env.CI ? 2 : undefined,
  // In CI also JSON, for the failed and flaky tests in the PR quality report
  // (scripts/e2e-report.ts).
  reporter: process.env.CI
    ? [
        ["html", { open: "never" }],
        ["json", { outputFile: "playwright-results.json" }],
      ]
    : "html",
  testIsolation: true,
  // Fails the run on CommonJS evaluated as ESM in the web dev server's SSR.
  globalTeardown: "./web-dev-log.ts",
  use: {
    baseURL: STATIC_URL,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      testIgnore: ["rooms/**", "phone/**"],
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
    {
      command: `bun --cwd=../rooms-worker x wrangler dev --port ${e2ePorts.roomsWorker}${inspectorFlag} --var ALLOWED_ORIGINS:${ROOMS_SITE_ORIGIN}`,
      url: `${ROOMS_WORKER_URL}/lobby?kind=royalty`,
      // Without an allowed Origin the Lobby answers 403, which Playwright
      // still counts as the server being up.
      reuseExistingServer: false,
      timeout: 120_000,
    },
    // A second preview of apps/static: Vite allows one per project unless
    // its lock is bypassed.
    {
      command: `bun --cwd=../static x vite build --outDir dist-rooms && bun --cwd=../static x vite preview --outDir dist-rooms --port ${e2ePorts.roomsSite} --strictPort --bypass-lock`,
      env: { VITE_ROOM_HOST: ROOMS_WORKER_URL },
      url: ROOMS_SITE_URL,
      reuseExistingServer: false,
      timeout: 180_000,
    },
    ...webStack,
  ],
});
