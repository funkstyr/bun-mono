#!/usr/bin/env bun
/**
 * The branch's risk tier (docs/agents/automerge.md) for the PR quality report:
 *
 *   RISK_REPORT=<path> bun scripts/risk-report.ts
 *
 * Diffs against `RISK_BASE` (default `origin/main`). Writes JSON;
 * `bun scripts/quality-report.ts` puts the tier in the summary line. Never
 * fails: the tier is informational.
 */
import { writeQualityFile } from "./quality-section";
import { parseNumstat, riskTier } from "./risk-tier";

const base = process.env["RISK_BASE"] ?? "origin/main";
const diff = Bun.spawnSync(["git", "diff", "--numstat", "--no-renames", `${base}...HEAD`]);

if (diff.exitCode !== 0) {
  throw new Error(`git diff against ${base} failed: ${diff.stderr.toString().trim()}`);
}

const { tier, reason } = riskTier(parseNumstat(diff.stdout.toString()));

console.log(`Risk: ${tier} (${reason})`);

if (process.env["RISK_REPORT"]) {
  await writeQualityFile(process.env["RISK_REPORT"], { kind: "risk", tier, reason });
}
