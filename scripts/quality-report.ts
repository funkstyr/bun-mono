#!/usr/bin/env bun
/**
 * Renders the PR quality report comment from the files the report steps
 * wrote (coverage, bundle, lint, risk, and one per e2e group):
 *
 *   bun scripts/quality-report.ts [dir]   # default quality-report/
 *
 * Prints the markdown, or writes it to `QUALITY_COMMENT=<path>`. In CI,
 * `CHECK_RESULT`, `E2E_RESULT` (the jobs' results), `E2E_RAN` ("true" unless
 * e2e was skipped), `HEAD_SHA` and `RUN_URL` fill in what the files can't
 * say. Runs in a job without write access; another job posts the result.
 */
import { qualityFileSchema } from "./quality-section";
import type { QualityFile } from "./quality-section";
import { renderComment } from "./quality-summary";

const dir = process.argv[2] ?? "quality-report";
const paths = await Array.fromAsync(new Bun.Glob("*.json").scan({ cwd: dir }));

const read = async (path: string): Promise<Array<QualityFile>> => {
  const parsed = qualityFileSchema.safeParse(await Bun.file(`${dir}/${path}`).json());

  if (!parsed.success) {
    console.error(`Skipping ${dir}/${path}: ${parsed.error.message}`);

    return [];
  }

  return [parsed.data];
};

const files = (await Promise.all(paths.toSorted().map(read))).flat();

const { CHECK_RESULT, E2E_RESULT, E2E_RAN, HEAD_SHA, RUN_URL } = process.env;

const jobs =
  CHECK_RESULT === undefined
    ? undefined
    : { check: CHECK_RESULT, e2e: E2E_RESULT ?? "", e2eRan: E2E_RAN === "true" };

const comment = renderComment({
  files,
  jobs,
  sha: HEAD_SHA || undefined,
  runUrl: RUN_URL || undefined,
});

if (process.env["QUALITY_COMMENT"]) {
  await Bun.write(process.env["QUALITY_COMMENT"], comment);
} else {
  console.log(comment);
}
