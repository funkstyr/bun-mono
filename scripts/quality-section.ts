// The machine-readable files the PR quality report is built from. Each report
// step in CI (coverage, bundle, lint, risk, and one e2e file per group) writes
// one into quality-report/; scripts/quality-report.ts reads them all and
// renders the comment. Also the marks the sections share.
import { z } from "zod";

export const PASS = "✅";
export const WARN = "⚠️";
export const FAIL = "❌";

const status = z.enum(["pass", "warn", "fail"]);

export type Status = z.infer<typeof status>;

/** A rendered section: its badge in the summary row, and its body (empty for none). */
const sectionSchema = z.object({
  kind: z.literal("section"),
  name: z.enum(["coverage", "bundle", "lint"]),
  status,
  /** Shown after the badge's mark, e.g. `±0` or `3`. */
  detail: z.string(),
  body: z.string(),
});

export type Section = z.infer<typeof sectionSchema>;

const e2eTestSchema = z.object({
  project: z.string(),
  title: z.string(),
  file: z.string(),
  line: z.number(),
  error: z.string().optional(),
});

/** One e2e group's results; the groups merge into one section. */
const e2eGroupSchema = z.object({
  kind: z.literal("e2e"),
  group: z.string(),
  passed: z.number(),
  failed: z.array(e2eTestSchema),
  flaky: z.array(e2eTestSchema),
});

export type E2eGroup = z.infer<typeof e2eGroupSchema>;

const riskSchema = z.object({
  kind: z.literal("risk"),
  tier: z.enum(["low", "medium", "high"]),
  reason: z.string(),
});

export type Risk = z.infer<typeof riskSchema>;

export const qualityFileSchema = z.discriminatedUnion("kind", [
  sectionSchema,
  e2eGroupSchema,
  riskSchema,
]);

export type QualityFile = z.infer<typeof qualityFileSchema>;

export function statusMark(value: Status): string {
  if (value === "fail") {
    return FAIL;
  }

  return value === "warn" ? WARN : PASS;
}

/** Writes one file for scripts/quality-report.ts to read. */
export async function writeQualityFile(path: string, file: QualityFile): Promise<void> {
  await Bun.write(path, `${JSON.stringify(file, null, 2)}\n`);
}
