import { defineConfig, devices } from "@playwright/test";

import { webStack, WEB_URL } from "./web-stack";

export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: "html",
  testIsolation: true,
  use: {
    baseURL: "http://localhost:4173/projects/",
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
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
    ...webStack,
  ],
});
