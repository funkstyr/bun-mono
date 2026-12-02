#!/usr/bin/env bun
/**
 * List `ready-for-agent` issues an agent can start right now: not a PRD, not
 * already claimed (`agent-in-progress`), and every issue named under the
 * body's `## Blocked by` heading is closed.
 *
 * Prints JSON, lowest issue number first. Used by the `work-issue` skill via
 * `bun issue:next`. Pass `--all` to include blocked/claimed issues with the
 * reason they were skipped.
 */
import { z } from "zod";

const READY = "ready-for-agent";
const CLAIMED = "agent-in-progress";
const PRD = "prd";

const issueSchema = z.object({
  number: z.number().int(),
  title: z.string(),
  body: z.string(),
  labels: z.array(z.object({ name: z.string() })),
});

type Issue = z.infer<typeof issueSchema>;

type Candidate = {
  number: number;
  title: string;
  blockedBy: Array<number>;
  openBlockers: Array<number>;
  claimed: boolean;
};

const gh = async (args: Array<string>): Promise<string> => {
  const proc = Bun.spawn(["gh", ...args], { stdout: "pipe", stderr: "pipe" });
  const out = await new Response(proc.stdout).text();
  const err = await new Response(proc.stderr).text();
  const code = await proc.exited;

  if (code !== 0) {
    throw new Error(`gh ${args.join(" ")} failed: ${err}`);
  }

  return out;
};

// Issue numbers under a `## Blocked by` (to-issues) or `### Blocked by`
// (GitHub issue form) heading, up to the next heading.
export const parseBlockers = (body: string): Array<number> => {
  const section = /^#{2,3}\s+Blocked by\s*$([\s\S]*?)(?=^#{2,3}\s|(?![\s\S]))/im.exec(body);

  if (!section?.[1]) {
    return [];
  }

  return [...section[1].matchAll(/#(\d+)/g)].map((m) => Number(m[1]));
};

const listReady = async (): Promise<Array<Issue>> => {
  const out = await gh([
    "issue",
    "list",
    "--state",
    "open",
    "--label",
    READY,
    "--limit",
    "200",
    "--json",
    "number,title,body,labels",
  ]);

  return z.array(issueSchema).parse(JSON.parse(out));
};

const openIssueNumbers = async (): Promise<Set<number>> => {
  const out = await gh(["issue", "list", "--state", "open", "--limit", "1000", "--json", "number"]);
  const rows = z.array(z.object({ number: z.number().int() })).parse(JSON.parse(out));

  return new Set(rows.map((r) => r.number));
};

const toCandidate = (issue: Issue, open: Set<number>): Candidate => {
  const blockedBy = parseBlockers(issue.body);

  return {
    number: issue.number,
    title: issue.title,
    blockedBy,
    openBlockers: blockedBy.filter((n) => open.has(n)),
    claimed: issue.labels.some((l) => l.name === CLAIMED),
  };
};

const main = async () => {
  const showAll = process.argv.includes("--all");
  const [ready, open] = await Promise.all([listReady(), openIssueNumbers()]);

  const candidates = ready
    .filter((issue) => !issue.labels.some((l) => l.name === PRD))
    .map((issue) => toCandidate(issue, open))
    .toSorted((a, b) => a.number - b.number);

  const available = candidates.filter((c) => !c.claimed && c.openBlockers.length === 0);

  console.log(JSON.stringify(showAll ? candidates : available, null, 2));
};

if (import.meta.main) {
  await main();
}
