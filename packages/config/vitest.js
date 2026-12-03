import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/** @typedef {import("vitest/config").ViteUserConfig} ViteUserConfig */
/** @typedef {NonNullable<ViteUserConfig["test"]>} TestConfig */

const browserSetupFile = fileURLToPath(new URL("./vitest-setup-browser.ts", import.meta.url));

// CI's 2-core runner runs every package's tests at once under turbo, so
// CPU-heavy tests (minimax search, agent-driven UI flows) can take several
// times longer there than locally. Locally the 5s default keeps hangs quick
// to notice.
const testTimeout = process.env.CI ? 20_000 : 5000;

/**
 * @param {TestConfig} [overrides]
 * @returns {ViteUserConfig}
 */
export function nodePreset(overrides = {}) {
  return defineConfig({
    test: {
      environment: "node",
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
      testTimeout,
      ...overrides,
    },
  });
}
