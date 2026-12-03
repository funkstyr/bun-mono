import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // `apps/*` minus `apps/e2e`, whose `*.spec.ts` are Playwright tests.
    projects: ["./packages/*", "./apps/*", "!./apps/e2e"],
  },
});
