// Pure reading of Playwright's JSON report and the e2e section of the PR
// quality report: the tests that failed, and the ones that only passed on a
// retry (CI retries twice, so those pass silently otherwise). Each e2e group
// writes its results (scripts/e2e-report.ts); the quality report merges the
// groups into one section.
import { z } from "zod";

import { FAIL, WARN } from "./quality-section";
import type { E2eGroup } from "./quality-section";

const specSchema = z.object({
  title: z.string(),
  file: z.string(),
  line: z.number(),
  tests: z.array(
    z.object({
      projectName: z.string(),
      status: z.string(),
      results: z.array(
        z.object({
          status: z.string(),
          error: z.object({ message: z.string().optional() }).optional(),
        }),
      ),
    }),
  ),
});

type Spec = z.infer<typeof specSchema>;

// Hand-written because the schema refers to itself.
type Suite = {
  title: string;
  file?: string | undefined;
  specs?: Array<Spec> | undefined;
  suites?: Array<Suite> | undefined;
};

const suiteSchema: z.ZodType<Suite> = z.lazy(() =>
  z.object({
    title: z.string(),
    file: z.string().optional(),
    specs: z.array(specSchema).optional(),
    suites: z.array(suiteSchema).optional(),
  }),
);

/** Playwright's JSON reporter output, trimmed to what the report reads. */
export const reportSchema = z.object({
  suites: z.array(suiteSchema),
  stats: z.object({ expected: z.number(), unexpected: z.number(), flaky: z.number() }),
});

export type E2eTest = {
  project: string;
  /** `file › describe › test`. */
  title: string;
  file: string;
  line: number;
  /** First line of the last error, ANSI codes removed. */
  error: string | undefined;
};

export type E2eResults = {
  passed: number;
  failed: Array<E2eTest>;
  flaky: Array<E2eTest>;
};

// Terminal colour codes: ESC, then `[`, digits and `;`, then `m`.
const ANSI = new RegExp(`${String.fromCodePoint(27)}\\[[\\d;]*m`, "g");

function firstLine(message: string | undefined): string | undefined {
  return message
    ?.replaceAll(ANSI, "")
    .split("\n")
    .find((line) => line.trim() !== "")
    ?.trim();
}

function collect(
  suite: Suite,
  path: ReadonlyArray<string>,
): Array<{ spec: Spec; path: Array<string> }> {
  const here = suite.title === "" ? [...path] : [...path, suite.title];

  return [
    ...(suite.specs ?? []).map((spec) => ({ spec, path: here })),
    ...(suite.suites ?? []).flatMap((child) => collect(child, here)),
  ];
}

export type E2eReport = z.infer<typeof reportSchema>;

export function readResults(report: E2eReport): E2eResults {
  const specs = report.suites.flatMap((suite) => collect(suite, []));

  const tests = specs.flatMap(({ spec, path }) =>
    spec.tests.map((test) => ({
      status: test.status,
      test: {
        project: test.projectName,
        title: [...path, spec.title].join(" › "),
        file: spec.file,
        line: spec.line,
        error: firstLine(test.results.findLast((r) => r.error !== undefined)?.error?.message),
      },
    })),
  );

  return {
    passed: report.stats.expected,
    failed: tests.filter((t) => t.status === "unexpected").map((t) => t.test),
    flaky: tests.filter((t) => t.status === "flaky").map((t) => t.test),
  };
}

/** The groups' results as one run, failures listed group by group. */
export function mergeGroups(groups: ReadonlyArray<E2eGroup>): E2eResults {
  const sorted = groups.toSorted((a, b) => a.group.localeCompare(b.group));

  const tests = (pick: "failed" | "flaky") =>
    sorted.flatMap((g) => g[pick].map((t): E2eTest => ({ ...t, error: t.error })));

  return {
    passed: sorted.reduce((total, g) => total + g.passed, 0),
    failed: tests("failed"),
    flaky: tests("flaky"),
  };
}

/** Keeps a value from breaking out of its list item or code span. */
const inline = (text: string): string => text.replaceAll("`", "'").replaceAll("\n", " ");

function item({ project, title, error }: E2eTest): string {
  const why = error === undefined ? "" : `\n  \`${inline(error)}\``;

  return `- **[${inline(project)}]** ${inline(title)}${why}`;
}

/**
 * Empty when every test passed first time: the section is left out.
 * `runUrl` links to the CI run, whose artifacts hold the Playwright report.
 */
export function renderE2eSection(results: E2eResults, runUrl: string | undefined): string {
  const { passed, failed, flaky } = results;

  if (failed.length === 0 && flaky.length === 0) {
    return "";
  }

  const report =
    runUrl === undefined
      ? []
      : [
          `Traces and screenshots: the \`playwright-report-<group>\` artifacts of [this run](${runUrl}).`,
          "",
        ];

  return [
    `**${failed.length > 0 ? FAIL : WARN} e2e: ${failed.length} failed, ${flaky.length} flaky, ${passed} passed**`,
    "",
    ...(failed.length > 0 ? ["**Failed**", "", ...failed.map(item), ""] : []),
    ...(flaky.length > 0
      ? ["**Flaky** (failed, then passed on a retry)", "", ...flaky.map(item), ""]
      : []),
    ...report,
  ].join("\n");
}
