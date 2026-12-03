import { mergeConfig } from "vitest/config";

import { nodePreset } from "@projects/config/vitest";

// Two projects: `unit` is the pure rules in Node; `runtime` runs the Worker
// and its Durable Objects in workerd (wrangler's test harness) and talks to
// them over HTTP and WebSockets, as browsers do. The shared preset still
// supplies the root settings, such as coverage.
export default mergeConfig(nodePreset(), {
  test: {
    projects: [
      {
        test: {
          name: "unit",
          environment: "node",
          include: ["src/**/*.test.ts", "scripts/**/*.test.ts"],
        },
      },
      {
        test: {
          name: "runtime",
          environment: "node",
          include: ["test/**/*.runtime.test.ts"],
          testTimeout: 20_000,
          hookTimeout: 30_000,
        },
      },
    ],
  },
});
