#!/usr/bin/env bun
/**
 * Run `bun audit` and fail on a high or critical advisory, except those
 * accepted in `audit-ignore.json`. Each accepted advisory names its GHSA (or
 * numeric) id and the reason it is safe to live with, so an ignore is a
 * reviewed decision rather than a silenced flag.
 *
 * Run by CI and on demand via `bun deps:audit`. Extra arguments pass through
 * to `bun audit` (e.g. `--json`).
 */
import { z } from "zod";

const IGNORE_FILE = "audit-ignore.json";
const AUDIT_LEVEL = "high";

const ignoreEntrySchema = z.object({
  id: z
    .string()
    .regex(/^(GHSA(-[23456789cfghjmpqrvwx]{4}){3}|\d+)$/, "a GHSA or numeric advisory id"),
  reason: z.string().trim().min(1, "a reason"),
});

export const ignoreListSchema = z.array(ignoreEntrySchema).superRefine((list, ctx) => {
  const ids = list.map((entry) => entry.id);
  const duplicate = ids.find((id, i) => ids.indexOf(id) !== i);

  if (duplicate !== undefined) {
    ctx.addIssue({ code: "custom", message: `${IGNORE_FILE} lists ${duplicate} twice` });
  }
});

type IgnoreList = z.infer<typeof ignoreListSchema>;

export const auditArgs = (ignores: IgnoreList, extra: Array<string> = []): Array<string> => [
  "audit",
  `--audit-level=${AUDIT_LEVEL}`,
  ...ignores.map((entry) => `--ignore=${entry.id}`),
  ...extra,
];

const main = async () => {
  const ignores = ignoreListSchema.parse(await Bun.file(IGNORE_FILE).json());

  const proc = Bun.spawn([process.execPath, ...auditArgs(ignores, process.argv.slice(2))], {
    stdout: "inherit",
    stderr: "inherit",
  });

  process.exit(await proc.exited);
};

if (import.meta.main) {
  await main();
}
