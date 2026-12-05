#!/usr/bin/env bun
/**
 * Lint warnings in the files this branch changes, as a section of the PR
 * quality report:
 *
 *   LINT_REPORT=<path> bun scripts/lint-report.ts
 *
 * Diffs against `LINT_BASE` (default `origin/main`). Runs oxlint with the
 * repo config; run it after `bun run check-types` (type-aware rules read the
 * packages' emitted types). Never fails: errors already fail `bun lint`.
 */
import { z } from "zod";

import { changedFiles } from "./changed-files";
import { renderLintSection, warningsInFiles } from "./lint-warnings";
import type { LintWarning } from "./lint-warnings";
import { writeQualityFile } from "./quality-section";

const outputSchema = z.object({
  diagnostics: z.array(
    z.object({
      message: z.string(),
      code: z.string().optional(),
      severity: z.string(),
      help: z.string().optional(),
      filename: z.string(),
      labels: z.array(z.object({ span: z.object({ line: z.number() }) })).optional(),
    }),
  ),
});

const lint = Bun.spawnSync(["bunx", "oxlint", "--format=json"]);
const output = outputSchema.parse(JSON.parse(lint.stdout.toString()));

const warnings: Array<LintWarning> = output.diagnostics
  .filter((d) => d.severity === "warning")
  .map((d) => ({
    file: d.filename,
    line: d.labels?.[0]?.span.line ?? 1,
    rule: d.code ?? "oxlint",
    message: d.message,
    help: d.help,
  }));

const inChanged = warningsInFiles(
  warnings,
  changedFiles(process.env["LINT_BASE"] ?? "origin/main"),
);

console.log(`${warnings.length} lint warnings, ${inChanged.length} in changed files`);

if (process.env["LINT_REPORT"]) {
  await writeQualityFile(process.env["LINT_REPORT"], renderLintSection(inChanged));
}
