import { describe, expect, test } from "bun:test";

import { mergeGroups, readResults, renderE2eSection } from "./e2e-results";
import type { E2eReport } from "./e2e-results";

const ESC = String.fromCodePoint(27);

const result = (status: string, message?: string) =>
  message === undefined ? { status } : { status, error: { message } };

// The shape of Playwright's JSON reporter output, trimmed to what's read.
const report: E2eReport = {
  suites: [
    {
      title: "rooms/royalty.spec.ts",
      file: "rooms/royalty.spec.ts",
      suites: [
        {
          title: "a full table",
          specs: [
            {
              title: "a fifth guest queues",
              file: "rooms/royalty.spec.ts",
              line: 40,
              tests: [
                {
                  projectName: "rooms",
                  status: "unexpected",
                  results: [
                    result(
                      "failed",
                      `${ESC}[31mError: expect(locator).toBeVisible() failed${ESC}[39m\n\nLocator: …`,
                    ),
                    result("failed", "Error: timed out\nmore"),
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
    {
      title: "web-tests/chat.spec.ts",
      file: "web-tests/chat.spec.ts",
      specs: [
        {
          title: "two signed-in users chat",
          file: "web-tests/chat.spec.ts",
          line: 12,
          tests: [
            {
              projectName: "web",
              status: "flaky",
              results: [result("failed", "Error: socket closed"), result("passed")],
            },
          ],
        },
        {
          title: "a message arrives",
          file: "web-tests/chat.spec.ts",
          line: 30,
          tests: [{ projectName: "web", status: "expected", results: [result("passed")] }],
        },
      ],
    },
  ],
  stats: { expected: 1, unexpected: 1, flaky: 1 },
};

describe("readResults", () => {
  test("finds failed and flaky tests through nested suites, with their last error", () => {
    const results = readResults(report);

    expect(results.passed).toBe(1);

    expect(results.failed).toEqual([
      {
        project: "rooms",
        title: "rooms/royalty.spec.ts › a full table › a fifth guest queues",
        file: "rooms/royalty.spec.ts",
        line: 40,
        error: "Error: timed out",
      },
    ]);

    expect(results.flaky.map((t) => [t.project, t.title, t.error])).toEqual([
      ["web", "web-tests/chat.spec.ts › two signed-in users chat", "Error: socket closed"],
    ]);
  });

  test("strips terminal colour codes from an error", () => {
    const coloured: E2eReport = {
      suites: [
        {
          title: "a.spec.ts",
          specs: [
            {
              title: "fails",
              file: "a.spec.ts",
              line: 1,
              tests: [
                {
                  projectName: "chromium",
                  status: "unexpected",
                  results: [
                    result(
                      "failed",
                      `${ESC}[31mError: expect(locator).toBeVisible() failed${ESC}[39m\n\nLocator: …`,
                    ),
                  ],
                },
              ],
            },
          ],
        },
      ],
      stats: { expected: 0, unexpected: 1, flaky: 0 },
    };

    expect(readResults(coloured).failed[0]?.error).toBe(
      "Error: expect(locator).toBeVisible() failed",
    );
  });
});

describe("renderE2eSection", () => {
  test("is empty when every test passed first time, so the section is left out", () => {
    expect(renderE2eSection({ passed: 14, failed: [], flaky: [] }, undefined)).toBe("");
  });

  test("lists failed and flaky tests and links the run", () => {
    const markdown = renderE2eSection(readResults(report), "https://example.test/runs/1");

    expect(markdown).toContain("**❌ e2e: 1 failed, 1 flaky, 1 passed**");
    expect(markdown).toContain(
      "- **[rooms]** rooms/royalty.spec.ts › a full table › a fifth guest queues\n  `Error: timed out`",
    );
    expect(markdown).toContain("**Flaky** (failed, then passed on a retry)");
    expect(markdown).toContain("[this run](https://example.test/runs/1)");
  });

  test("marks a run with only flaky tests as a warning", () => {
    const flakyOnly = { ...readResults(report), failed: [] };

    expect(renderE2eSection(flakyOnly, undefined)).toContain("**⚠️ e2e: 0 failed, 1 flaky");
  });
});

const e2eTest = (project: string, title: string) => ({
  project,
  title,
  file: "a.spec.ts",
  line: 1,
});

describe("mergeGroups", () => {
  test("adds up the groups' passes and lists their failures group by group", () => {
    const merged = mergeGroups([
      { kind: "e2e", group: "web", passed: 30, failed: [e2eTest("web", "w")], flaky: [] },
      { kind: "e2e", group: "pages", passed: 60, failed: [e2eTest("phone", "p")], flaky: [] },
      { kind: "e2e", group: "rooms", passed: 23, failed: [], flaky: [e2eTest("rooms", "r")] },
    ]);

    expect(merged.passed).toBe(113);
    expect(merged.failed.map((t) => t.title)).toEqual(["p", "w"]);
    expect(merged.flaky.map((t) => t.title)).toEqual(["r"]);
  });
});
