import { fileURLToPath } from "node:url";
import { mergeConfig } from "vitest/config";

import { browserPreset } from "@bun-mono/config/vitest";

const browserSetup = fileURLToPath(import.meta.resolve("@bun-mono/config/vitest-setup-browser"));
const uiSdkSetup = fileURLToPath(import.meta.resolve("@bun-mono/config/vitest-setup-ui-sdk"));

export default mergeConfig(
  browserPreset({
    setupFiles: [browserSetup, uiSdkSetup],
  }),
  { resolve: { tsconfigPaths: true } },
);
