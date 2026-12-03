import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/** @typedef {import("vitest/config").ViteUserConfig} ViteUserConfig */
/** @typedef {NonNullable<ViteUserConfig["test"]>} TestConfig */

const browserSetupFile = fileURLToPath(new URL("./vitest-setup-browser.ts", import.meta.url));

/**
 * v8 coverage for `vitest run --coverage` (each workspace's `coverage`
 * script). Every source file counts, tested or not, so an untested new file
 * lowers the number. `json-summary` feeds the ratchet in scripts/coverage.ts.
 *
 * @type {TestConfig["coverage"]}
 */
const coverage = {
  provider: "v8",
  reporter: ["text-summary", "json-summary"],
  include: ["src/**/*.{ts,tsx}"],
  exclude: [
    "**/*.test.{ts,tsx}",
    "**/*.spec.{ts,tsx}",
    "**/__tests__/**",
    "**/_test-utils.ts",
    "**/*.d.ts",
    "**/*.gen.ts",
  ],
};

/**
 * @param {TestConfig} [overrides]
 * @returns {ViteUserConfig}
 */
export function nodePreset(overrides = {}) {
  return defineConfig({
    test: {
      environment: "node",
      coverage,
      ...overrides,
    },
  });
}

/**
 * @param {TestConfig} [overrides]
 * @returns {ViteUserConfig}
 */
export function browserPreset(overrides = {}) {
  return defineConfig({
    test: {
      environment: "jsdom",
      setupFiles: [browserSetupFile],
      coverage,
      ...overrides,
    },
  });
}
