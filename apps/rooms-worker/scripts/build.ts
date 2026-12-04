// Bundles the Worker with arktype precompiled: each Type becomes a standalone
// validator at build time, so arktype's parser doesn't ship and nothing calls
// `new Function` inside a request (Workers forbid it there). Wrangler runs
// this as the `build` command in wrangler.jsonc, for dev, deploy, Previews and
// the runtime tests, then bundles `dist/worker.js` as usual.
import { precompile } from "@ark/aot/unplugin";
import { build } from "esbuild";
import { mkdir, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

// Built in memory, then each file written beside its target and renamed
// over it: the runtime tests start one harness per file at once, each
// running this build, and a harness must never read another's half-written
// dist/worker.js ("No matching export ... for import default").
const result = await build({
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
  write: false,
});

async function writeAtomically(path: string, contents: Uint8Array): Promise<void> {
  const temporary = `${path}.${process.pid}.tmp`;

  await mkdir(dirname(path), { recursive: true });
  await writeFile(temporary, contents);
  await rename(temporary, path);
}

await Promise.all(result.outputFiles.map((file) => writeAtomically(file.path, file.contents)));
