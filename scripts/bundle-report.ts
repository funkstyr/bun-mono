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
 * - `BUNDLE_REPORT=<path>` writes the bundle section of the PR quality
 *   report (JSON; `bun scripts/quality-report.ts` renders it).
 * - `BUNDLE_OK=true` when the PR has the `bundle-ok` label.
 * - `BUNDLE_BASE_EXACT=true` when `BUNDLE_BASE` was recorded for the PR's base
 *   commit; otherwise growth past the budget only warns.
 *
 * Run after `bun run build`. With a report and main's sizes, fails when an
 * app's gzipped JS grew past the budget (10 kB) and `BUNDLE_OK` isn't set,
 * after writing the section.
 */
import { existsSync } from "node:fs";
import { z } from "zod";

import { assetKey, kb, renderBundleSection } from "./bundle-size";
import type { AppSizes, BundleSizes } from "./bundle-size";
import { writeQualityFile } from "./quality-section";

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

const reportPath = process.env["BUNDLE_REPORT"];

if (reportPath) {
  const base = await readBase(process.env["BUNDLE_BASE"]);
  const bundleOk = process.env["BUNDLE_OK"] === "true";
  // Set by CI: "true" when main's sizes came from the run for the PR's base commit.
  const baseIsPrBase = process.env["BUNDLE_BASE_EXACT"] === "true";
  const section = renderBundleSection({ base, current, bundleOk, baseIsPrBase });

  await writeQualityFile(reportPath, section);

  if (section.status === "fail") {
    console.error(`\n${section.body}`);
    process.exit(1);
  }
}
