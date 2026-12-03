import { defineConfig } from "vitest/config";

// Two projects: `unit` is the pure rules in Node; `runtime` runs the Worker
// and its Durable Objects in workerd (wrangler's test harness) and talks to
// them over HTTP and WebSockets, as browsers do.
export default defineConfig({
  test: {
    projects: [
      { test: { name: "unit", environment: "node", include: ["src/**/*.test.ts"] } },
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
