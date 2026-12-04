// Bundles the Worker with arktype precompiled: each Type becomes a standalone
// validator at build time, so arktype's parser doesn't ship and nothing calls
// `new Function` inside a request (Workers forbid it there). Wrangler runs
// this as the `build` command in wrangler.jsonc, for dev, deploy, Previews and
// the runtime tests, then bundles `dist/worker.js` as usual.
import { precompile } from "@ark/aot/unplugin";
import { build } from "esbuild";

await build({
  entryPoints: ["src/worker.ts"],
  outfile: "dist/worker.js",
  bundle: true,
  format: "esm",
  platform: "neutral",
  target: "es2024",
  // What workerd resolves; "production" drops the validators' development checks.
  conditions: ["workerd", "worker", "browser", "production"],
  mainFields: ["module", "main"],
  external: ["cloudflare:*", "node:*"],
  sourcemap: true,
  logLevel: "warning",
  plugins: [precompile.esbuild()],
});
