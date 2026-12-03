#!/usr/bin/env bun
import { gzipSync } from "bun";
/**
 * Measures the gzipped JS and CSS each built app ships, then:
 *
 *   bun scripts/bundle-report.ts                 # print the sizes
 *
 * - `BUNDLE_SIZES=<path>` writes the sizes as JSON (CI keeps main's as an
 *   artifact).
 * - `BUNDLE_BASE=<path>` reads main's sizes to compare against; missing is
 *   fine, the section then says there's nothing to compare yet.
 * - `BUNDLE_REPORT=<path>` writes the markdown section of the PR quality
 *   report.
 *
 * Run after `bun run build`. Never fails the build: this is a report.
 */
import { existsSync } from "node:fs";
import { z } from "zod";

import { assetKey, kb, renderBundleSection } from "./bundle-size";
import type { AppSizes, BundleSizes } from "./bundle-size";

// The client assets each app serves. apps/web's dist/server never reaches a
// browser.
const APPS = {
  static: "apps/static/dist",
  web: "apps/web/dist/client",
} as const;

const sizesSchema = z.record(z.string(), z.record(z.string(), z.number()));

const measure = async (dir: string): Promise<AppSizes> => {
  if (!existsSync(dir)) {
    return {};
  }

  const files = await Array.fromAsync(new Bun.Glob("**/*.{js,css}").scan({ cwd: dir }));

  const measured = await Promise.all(
    files.map(async (file) => {
      const bytes = await Bun.file(`${dir}/${file}`).bytes();

      return [assetKey(file), gzipSync(bytes).byteLength] as const;
    }),
  );

  const sizes: AppSizes = {};

  for (const [key, bytes] of measured) {
    sizes[key] = (sizes[key] ?? 0) + bytes;
  }

  return sizes;
};

const readBase = async (path: string | undefined): Promise<BundleSizes | undefined> => {
  if (path === undefined) {
    return undefined;
  }

  const file = Bun.file(path);

  return (await file.exists()) ? sizesSchema.parse(await file.json()) : undefined;
};

const entries = await Promise.all(
  Object.entries(APPS).map(async ([app, dir]) => [app, await measure(dir)] as const),
);

const current: BundleSizes = Object.fromEntries(entries.filter(([, s]) => Object.keys(s).length));

for (const [app, sizes] of Object.entries(current)) {
  const total = Object.values(sizes).reduce((a, b) => a + b, 0);

  console.log(`${app}: ${kb(total)} gzipped across ${Object.keys(sizes).length} assets`);
}

if (process.env["BUNDLE_SIZES"]) {
  await Bun.write(process.env["BUNDLE_SIZES"], JSON.stringify(current, null, 2));
}

if (process.env["BUNDLE_REPORT"]) {
  const base = await readBase(process.env["BUNDLE_BASE"]);

  await Bun.write(process.env["BUNDLE_REPORT"], renderBundleSection(base, current));
}
