import { fileURLToPath } from "node:url";
import { defineConfig, mergeConfig } from "vitest/config";

/** @typedef {import("vitest/config").ViteUserConfig} ViteUserConfig */
/** @typedef {NonNullable<ViteUserConfig["test"]>} TestConfig */

const browserSetupFile = fileURLToPath(new URL("./vitest-setup-browser.ts", import.meta.url));

const uiSdkSetupFile = fileURLToPath(new URL("./vitest-setup-ui-sdk.ts", import.meta.url));

// CI's 2-core runner runs every package's tests at once under turbo, so
// CPU-heavy tests (minimax search, agent-driven UI flows) can take several
// times longer there than locally. Locally the 5s default keeps hangs quick
// to notice.
const testTimeout = process.env.CI ? 20_000 : 5000;

/**
 * v8 coverage for `vitest run --coverage` (each workspace's `coverage`
 * script), or for every test run when `VITEST_COVERAGE=1`: CI sets that so
 * the suite runs once and still reports coverage. Every source file counts,
 * tested or not, so an untested new file lowers the number. `json-summary`
 * feeds the ratchet in scripts/coverage.ts.
 *
 * @type {TestConfig["coverage"]}
 */
const coverage = {
  enabled: process.env.VITEST_COVERAGE === "1",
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
      testTimeout,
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
      testTimeout,
      ...overrides,
    },
  });
}

/**
 * The browser preset plus the ui-sdk jsdom stubs (popover, layout,
 * matchMedia): for packages whose tests drive ui-sdk components.
 *
 * @param {TestConfig} [overrides]
 * @returns {ViteUserConfig}
 */
export function uiPreset(overrides = {}) {
  return browserPreset({ setupFiles: [browserSetupFile, uiSdkSetupFile], ...overrides });
}

/**
 * The ui preset for a Vite app: also resolves the app's tsconfig `paths`
 * (the `@/*` alias).
 *
 * @param {TestConfig} [overrides]
 * @returns {ViteUserConfig}
 */
export function uiAppPreset(overrides = {}) {
  return mergeConfig(uiPreset(overrides), { resolve: { tsconfigPaths: true } });
}
