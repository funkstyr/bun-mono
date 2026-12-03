#!/usr/bin/env bun
/**
 * Check that every workspace package's `package.json#exports` matches what
 * its build produces: each `dist` target must be built from a source by the
 * package's tsdown entry patterns (or copied in), each other target must
 * exist, and each top-level `src` file (not a test) must have an export
 * unless `package.json#unexported` lists it.
 *
 * Reads sources and imports each `tsdown.config.ts`, so it needs no build.
 * Run by `bun check` and CI via `bun check:exports`; exits 1 on any problem.
 */
import path from "node:path";
import { z } from "zod";

import { checkPackageExports, exportsSchema } from "./package-exports";
import type { ExportsPackage } from "./package-exports";

const ROOT = path.resolve(import.meta.dir, "..");

const manifestSchema = z.object({
  name: z.string(),
  exports: exportsSchema.optional(),
  unexported: z.array(z.string()).default([]),
});

const tsdownSchema = z.object({
  entry: z.array(z.string()).default([]),
  copy: z.array(z.object({ to: z.string() })).default([]),
});

const listFiles = async (dir: string): Promise<Array<string>> => {
  const files = await Array.fromAsync(new Bun.Glob("**/*").scan({ cwd: dir }));

  return files.filter((file) => !/^(node_modules|dist|\.turbo)\//.test(file)).toSorted();
};

const readTsdown = async (dir: string): Promise<z.infer<typeof tsdownSchema>> => {
  const configPath = path.join(dir, "tsdown.config.ts");

  if (!(await Bun.file(configPath).exists())) {
    return { entry: [], copy: [] };
  }

  const module: unknown = await import(configPath);

  return z.object({ default: tsdownSchema }).parse(module).default;
};

const readPackage = async (dir: string): Promise<ExportsPackage | undefined> => {
  const manifest = manifestSchema.parse(await Bun.file(path.join(dir, "package.json")).json());

  if (manifest.exports === undefined) {
    return undefined;
  }

  const [files, tsdown] = await Promise.all([listFiles(dir), readTsdown(dir)]);

  return {
    name: manifest.name,
    exports: manifest.exports,
    files,
    entryPatterns: tsdown.entry,
    copied: tsdown.copy.map(({ to }) => path.posix.normalize(to)),
    unexported: manifest.unexported,
  };
};

const main = async (): Promise<void> => {
  const workspaces = z
    .object({ workspaces: z.object({ packages: z.array(z.string()) }) })
    .parse(await Bun.file(path.join(ROOT, "package.json")).json()).workspaces.packages;

  const manifests = await Promise.all(
    workspaces.map((pattern) =>
      Array.fromAsync(new Bun.Glob(`${pattern}/package.json`).scan({ cwd: ROOT })),
    ),
  );

  const packages = await Promise.all(
    manifests.flat().map((manifest) => readPackage(path.join(ROOT, path.dirname(manifest)))),
  );

  const checked = packages
    .filter((pkg) => pkg !== undefined)
    .toSorted((a, b) => a.name.localeCompare(b.name));

  const problems = checked.flatMap(checkPackageExports);

  if (problems.length > 0) {
    console.error(problems.join("\n"));
    process.exit(1);
  }

  console.log(`exports match the build in ${checked.length} packages`);
};

if (import.meta.main) {
  await main();
}
