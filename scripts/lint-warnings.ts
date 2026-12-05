// Pure selection and rendering of the lint warnings a PR should see: those in
// files it changes. Warnings don't fail `bun lint`, so without this nobody
// reads them. scripts/lint-report.ts runs oxlint and writes the section.
import { WARN } from "./quality-section";
import type { Section } from "./quality-section";

export type LintWarning = {
  file: string;
  line: number;
  rule: string;
  message: string;
  help: string | undefined;
};

const MAX_LISTED = 30;

export function warningsInFiles(
  warnings: ReadonlyArray<LintWarning>,
  files: ReadonlyArray<string>,
): Array<LintWarning> {
  const changed = new Set(files);

  return warnings
    .filter((w) => changed.has(w.file))
    .toSorted((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
}

/** Keeps a value from breaking out of its list item or code span. */
const inline = (text: string): string => text.replaceAll("`", "'").replaceAll("\n", " ");

function item({ file, line, rule, message, help }: LintWarning): string {
  const why = help === undefined ? "" : ` ${inline(help)}`;

  return `- \`${inline(file)}:${line}\` **${inline(rule)}**: ${inline(message)}${why}`;
}

/** No body when the PR's files have no warnings: just the badge. */
export function renderLintSection(warnings: ReadonlyArray<LintWarning>): Section {
  if (warnings.length === 0) {
    return { kind: "section", name: "lint", status: "pass", detail: "", body: "" };
  }

  const more = warnings.length - MAX_LISTED;

  const body = [
    `**${WARN} Lint warnings in changed files (${warnings.length})**`,
    "",
    ...warnings.slice(0, MAX_LISTED).map(item),
    ...(more > 0 ? [`- …and ${more} more`] : []),
    "",
    "<sub>Warnings don't fail CI. They point at something worth fixing while the file is open, " +
      "such as splitting a file over the 400-line limit.</sub>",
    "",
  ].join("\n");

  return { kind: "section", name: "lint", status: "warn", detail: `${warnings.length}`, body };
}
