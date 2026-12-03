#!/usr/bin/env bun
/**
 * The e2e section of the PR quality report, from Playwright's JSON report:
 *
 *   E2E_RESULTS=apps/e2e/playwright-results.json E2E_REPORT=<path> bun scripts/e2e-report.ts
 *
 * Writes nothing when the results file is missing (the job failed before
 * any test ran; its log says why). Never fails: the e2e step already did.
 */
import { readResults, renderE2eSection, reportSchema } from "./e2e-results";

const resultsPath = process.env["E2E_RESULTS"] ?? "apps/e2e/playwright-results.json";
const file = Bun.file(resultsPath);

if (await file.exists()) {
  const results = readResults(reportSchema.parse(await file.json()));
  const { GITHUB_SERVER_URL: server, GITHUB_REPOSITORY: repo, GITHUB_RUN_ID: runId } = process.env;

  const runUrl = server && repo && runId ? `${server}/${repo}/actions/runs/${runId}` : undefined;

  console.log(
    `e2e: ${results.failed.length} failed, ${results.flaky.length} flaky, ${results.passed} passed`,
  );

  if (process.env["E2E_REPORT"]) {
    await Bun.write(process.env["E2E_REPORT"], renderE2eSection(results, runUrl));
  }
} else {
  console.log(`No e2e results at ${resultsPath}; nothing to report.`);
}
