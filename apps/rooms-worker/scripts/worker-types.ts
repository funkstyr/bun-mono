// `bun run types [--check]`: `wrangler types` for src/worker-configuration.d.ts.
// wrangler.jsonc's `main` is the built dist/worker.js (scripts/build.ts), and
// `wrangler types` would both run that build and type the Durable Object
// namespaces from it, which has no types. So this runs it on a copy of the
// config with `main` back on src/worker.ts and no `build`.
import { unlinkSync } from "node:fs";
import { experimental_readRawConfig } from "wrangler";

const TYPES_CONFIG = "wrangler.types.json";

const { rawConfig } = experimental_readRawConfig({ config: "wrangler.jsonc" });
const { build: _build, ...config } = rawConfig;

await Bun.write(TYPES_CONFIG, JSON.stringify({ ...config, main: "src/worker.ts" }));

try {
  const wrangler = Bun.spawn(
    [
      "wrangler",
      "types",
      "--config",
      TYPES_CONFIG,
      "--include-runtime=false",
      "--strict-vars=false",
      "src/worker-configuration.d.ts",
      ...process.argv.slice(2),
    ],
    { stdout: "inherit", stderr: "inherit" },
  );

  process.exitCode = await wrangler.exited;
} finally {
  unlinkSync(TYPES_CONFIG);
}
