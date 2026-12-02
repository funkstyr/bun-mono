#!/usr/bin/env bun
/**
 * List `ready-for-agent` issues an agent can start right now: not a PRD, not
 * already claimed (`agent-in-progress`), and every issue named under the
 * body's `## Blocked by` heading is either closed or has an open PR the new
 * branch can stack on. Each entry's `stack` says where to branch from.
 *
 * Prints JSON, lowest issue number first. Used by the `work-issue` skill via
 * `bun issue:next`. Pass `--all` to include blocked/claimed issues with the
 * reason they were skipped. Pass `--stack-on <PR>` to plan every issue on top
 * of that PR instead (a user-requested override, e.g. one stack per PRD).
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
  stack: StackPlan;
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

type OpenPr = { number: number; head: string; base: string };

// Where an issue's branch starts: off main, on top of an open blocker's PR
// (joining its stack), or not yet. `chain` lists the stack's PR numbers,
// bottom to top, that the new PR goes above.
export type StackPlan =
  | { kind: "main" }
  | { kind: "stack"; onIssue: number; branch: string; chain: Array<number> }
  | { kind: "wait"; reason: string };

export const issueFromBranch = (branch: string): number | undefined => {
  const match = /^issue\/(\d+)-/.exec(branch);

  return match?.[1] ? Number(match[1]) : undefined;
};

// PRs from the bottom of the stack up to and including `top`.
const chainBelow = (top: OpenPr, prs: Array<OpenPr>): Array<OpenPr> => {
  const below = prs.find((p) => p.head === top.base);

  return below ? [...chainBelow(below, prs), top] : [top];
};

// Stacks are linear, so the issue can only stack when its open blockers all
// sit on one chain and the topmost of them has nothing above it yet. An issue
// that already has its own open PR has nothing left to start.
export const planStack = (
  issue: number,
  openBlockers: Array<number>,
  prs: Array<OpenPr>,
): StackPlan => {
  const own = prs.find((p) => issueFromBranch(p.head) === issue);

  if (own) {
    return { kind: "wait", reason: `#${issue} already has PR #${own.number}` };
  }

  if (openBlockers.length === 0) {
    return { kind: "main" };
  }

  const blockerPrs = [];

  for (const blocker of openBlockers) {
    const pr = prs.find((p) => issueFromBranch(p.head) === blocker);

    if (!pr) {
      return { kind: "wait", reason: `#${blocker} has no open PR` };
    }

    blockerPrs.push({ issue: blocker, pr });
  }

  const top = blockerPrs
    .map((blocker) => ({
      issue: blocker.issue,
      pr: blocker.pr,
      chain: chainBelow(blocker.pr, prs),
    }))
    .find(({ chain }) => {
      const covered = new Set(chain.map((p) => issueFromBranch(p.head)));

      return openBlockers.every((n) => covered.has(n));
    });

  if (!top) {
    const list = openBlockers.map((n) => `#${n}`).join(", ");

    return { kind: "wait", reason: `open blockers ${list} are not in one stack` };
  }

  const above = prs.find((p) => p.base === top.pr.head);

  if (above) {
    const aboveIssue = issueFromBranch(above.head);
    const label = aboveIssue === undefined ? `PR #${above.number}` : `#${aboveIssue}`;

    return { kind: "wait", reason: `#${top.issue}'s PR already has ${label} stacked on it` };
  }

  return {
    kind: "stack",
    onIssue: top.issue,
    branch: top.pr.head,
    chain: top.chain.map((p) => p.number),
  };
};

// The override: stack on a PR the user chose rather than the one the blockers
// imply. Still refuses anything that would break the stack: a PR that isn't
// open or isn't the top of its stack, a blocker the chosen stack doesn't
// contain, or an issue that already has its own PR.
export const planStackOn = (
  issue: number,
  openBlockers: Array<number>,
  prs: Array<OpenPr>,
  prNumber: number,
): StackPlan => {
  const own = prs.find((p) => issueFromBranch(p.head) === issue);

  if (own) {
    return { kind: "wait", reason: `#${issue} already has PR #${own.number}` };
  }

  const target = prs.find((p) => p.number === prNumber);

  if (!target) {
    return { kind: "wait", reason: `PR #${prNumber} is not open` };
  }

  const above = prs.find((p) => p.base === target.head);

  if (above) {
    return {
      kind: "wait",
      reason: `PR #${prNumber} already has PR #${above.number} stacked on it`,
    };
  }

  const chain = chainBelow(target, prs);
  const covered = new Set(chain.map((p) => issueFromBranch(p.head)));
  const missing = openBlockers.find((n) => !covered.has(n));

  if (missing !== undefined) {
    return { kind: "wait", reason: `open blocker #${missing} is not in PR #${prNumber}'s stack` };
  }

  return {
    kind: "stack",
    onIssue: issueFromBranch(target.head) ?? 0,
    branch: target.head,
    chain: chain.map((p) => p.number),
  };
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

const listOpenPrs = async (): Promise<Array<OpenPr>> => {
  const out = await gh([
    "pr",
    "list",
    "--state",
    "open",
    "--limit",
    "200",
    "--json",
    "number,headRefName,baseRefName",
  ]);

  const rows = z
    .array(z.object({ number: z.number().int(), headRefName: z.string(), baseRefName: z.string() }))
    .parse(JSON.parse(out));

  return rows.map((r) => ({ number: r.number, head: r.headRefName, base: r.baseRefName }));
};

const toCandidate = (
  issue: Issue,
  open: Set<number>,
  prs: Array<OpenPr>,
  stackOn: number | undefined,
): Candidate => {
  const blockedBy = parseBlockers(issue.body);
  const openBlockers = blockedBy.filter((n) => open.has(n));

  return {
    number: issue.number,
    title: issue.title,
    blockedBy,
    openBlockers,
    claimed: issue.labels.some((l) => l.name === CLAIMED),
    stack:
      stackOn === undefined
        ? planStack(issue.number, openBlockers, prs)
        : planStackOn(issue.number, openBlockers, prs, stackOn),
  };
};

const stackOnArg = (argv: Array<string>): number | undefined => {
  const index = argv.indexOf("--stack-on");

  if (index === -1) {
    return undefined;
  }

  const pr = Number(argv[index + 1]);

  if (!Number.isInteger(pr) || pr <= 0) {
    throw new Error("--stack-on needs a PR number");
  }

  return pr;
};

const main = async () => {
  const showAll = process.argv.includes("--all");
  const stackOn = stackOnArg(process.argv);
  const [ready, open, prs] = await Promise.all([listReady(), openIssueNumbers(), listOpenPrs()]);

  const candidates = ready
    .filter((issue) => !issue.labels.some((l) => l.name === PRD))
    .map((issue) => toCandidate(issue, open, prs, stackOn))
    .toSorted((a, b) => a.number - b.number);

  const available = candidates.filter((c) => !c.claimed && c.stack.kind !== "wait");

  console.log(JSON.stringify(showAll ? candidates : available, null, 2));
};

if (import.meta.main) {
  await main();
}
