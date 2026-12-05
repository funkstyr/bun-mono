// Pure rendering of the whole PR quality report comment: a summary line with
// the overall result and the risk tier, one badge per section, then the
// sections that have something to say. scripts/quality-report.ts reads the
// files the report steps wrote and posts nothing itself.
import { mergeGroups, renderE2eSection } from "./e2e-results";
import type { E2eResults } from "./e2e-results";
import { FAIL, PASS, statusMark, WARN } from "./quality-section";
import type { E2eGroup, QualityFile, Risk, Section } from "./quality-section";

/** GitHub's `needs.<job>.result`: success, failure, cancelled or skipped. */
export type JobResults = { check: string; e2e: string; e2eRan: boolean };

export type CommentInput = {
  files: ReadonlyArray<QualityFile>;
  /** Undefined outside CI: missing sections then read "not run". */
  jobs: JobResults | undefined;
  sha: string | undefined;
  runUrl: string | undefined;
};

const LABELS = { coverage: "Coverage", lint: "Lint", bundle: "Bundle" } as const;

const ORDER = ["coverage", "lint", "bundle"] as const;

const NOT_RUN = "➖ not run";

type E2eSummary = { badge: string; failed: boolean; warned: boolean; body: string };

function e2eSummary(groups: ReadonlyArray<E2eGroup>, input: CommentInput): E2eSummary {
  const jobFailed = input.jobs?.e2e === "failure";

  if (groups.length === 0) {
    if (input.jobs !== undefined && !input.jobs.e2eRan) {
      return { badge: "e2e ⏭️ skipped", failed: false, warned: false, body: "" };
    }

    const badge = jobFailed ? `e2e ${FAIL}` : `e2e ${NOT_RUN}`;

    return { badge, failed: jobFailed, warned: false, body: "" };
  }

  const results: E2eResults = mergeGroups(groups);
  const { passed, failed, flaky } = results;
  const body = renderE2eSection(results, input.runUrl);

  if (failed.length > 0 || jobFailed) {
    const count = failed.length > 0 ? ` ${failed.length} failed` : "";

    return { badge: `e2e ${FAIL}${count}`, failed: true, warned: false, body };
  }

  if (flaky.length > 0) {
    return { badge: `e2e ${WARN} ${flaky.length} flaky`, failed: false, warned: true, body };
  }

  return { badge: `e2e ${PASS} ${passed}`, failed: false, warned: false, body };
}

function sectionBadge(name: (typeof ORDER)[number], section: Section | undefined): string {
  if (section === undefined) {
    return `${LABELS[name]} ${NOT_RUN}`;
  }

  const detail = section.detail === "" ? "" : ` ${section.detail}`;

  return `${LABELS[name]} ${statusMark(section.status)}${detail}`;
}

function headline(failures: ReadonlyArray<string>, warned: boolean): string {
  if (failures.length > 0) {
    return `${FAIL} failed: ${failures.join(", ")}`;
  }

  return warned ? `${WARN} passed, with warnings` : `${PASS} all passed`;
}

const capitalize = (text: string): string => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

function riskText(risk: Risk | undefined): string {
  return risk === undefined ? "" : ` · Risk: ${risk.tier} (${risk.reason})`;
}

export function renderComment(input: CommentInput): string {
  const sections = new Map<string, Section>();
  const groups: Array<E2eGroup> = [];
  let risk: Risk | undefined;

  for (const file of input.files) {
    if (file.kind === "section") {
      sections.set(file.name, file);
    } else if (file.kind === "e2e") {
      groups.push(file);
    } else {
      risk = file;
    }
  }

  const ordered = ORDER.map((name) => ({ name, section: sections.get(name) }));
  const e2e = e2eSummary(groups, input);

  const failedSections = ordered.filter((s) => s.section?.status === "fail");
  const checkOnly = input.jobs?.check === "failure" && failedSections.length === 0;

  const failures = [
    ...failedSections.map((s) => LABELS[s.name]),
    ...(e2e.failed ? ["e2e"] : []),
    ...(checkOnly ? ["check"] : []),
  ];

  const warned = e2e.warned || ordered.some((s) => s.section?.status === "warn");
  const badges = [...ordered.map((s) => sectionBadge(s.name, s.section)), e2e.badge];
  const bodies = [...ordered.map((s) => s.section?.body ?? ""), e2e.body].filter((b) => b !== "");

  const footer = [
    ...(input.sha === undefined ? [] : [`For ${input.sha.slice(0, 7)}`]),
    ...(input.runUrl === undefined ? [] : [`[run](${input.runUrl})`]),
    "updated on every push",
  ];

  return [
    `## Quality report · ${headline(failures, warned)}${riskText(risk)}`,
    "",
    `| ${badges.join(" | ")} |`,
    "",
    ...bodies.flatMap((body) => [body.trimEnd(), ""]),
    `<sub>${capitalize(footer.join(" · "))}.</sub>`,
    "",
  ].join("\n");
}
