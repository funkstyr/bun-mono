import { defineConfig, devices } from "@playwright/test";

import { webStack, WEB_URL } from "./web-stack";

// Multiplayer specs (tests/rooms) play guest Rooms against a local
// rooms-worker. Both servers for them are local-only: the worker runs in
// wrangler's local runtime, and the static bundle for these specs is built
// with VITE_ROOM_HOST pointing at it, never at the deployed worker.
const ROOMS_WORKER_PORT = 8788;
const ROOMS_SITE_PORT = 4174;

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
    baseURL: "http://localhost:4173/projects/",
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
        baseURL: `http://localhost:${ROOMS_SITE_PORT}/projects/`,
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
      command: "bun --cwd=../static run serve",
      url: "http://localhost:4173/projects/",
      reuseExistingServer: !process.env.CI,
    },
    {
      command: `bun --cwd=../rooms-worker x wrangler dev --port ${ROOMS_WORKER_PORT} --var ALLOWED_ORIGINS:http://localhost:${ROOMS_SITE_PORT}`,
      url: `http://localhost:${ROOMS_WORKER_PORT}/lobby?kind=royalty`,
      // Without an allowed Origin the Lobby answers 403, which Playwright
      // still counts as the server being up.
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    // A second preview of apps/static: Vite allows one per project unless
    // its lock is bypassed.
    {
      command: `bun --cwd=../static x vite build --outDir dist-rooms && bun --cwd=../static x vite preview --outDir dist-rooms --port ${ROOMS_SITE_PORT} --strictPort --bypass-lock`,
      env: { VITE_ROOM_HOST: `http://localhost:${ROOMS_WORKER_PORT}` },
      url: `http://localhost:${ROOMS_SITE_PORT}/projects/`,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
    ...webStack,
  ],
});
