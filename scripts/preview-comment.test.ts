import { describe, expect, test } from "bun:test";

import { PREVIEW_COMMENT_MARKER, PREVIEW_REMOVED_MARKER, previewComment } from "./preview-comment";
import { previewUrls } from "./preview-name";

const urls = previewUrls({ pr: 157 }, "acme");
const sha = "0123456789abcdef";

describe("previewComment", () => {
  test("starts every state with the marker the workflow finds it by", () => {
    for (const body of [
      previewComment({ status: "deployed", sha, urls, deployments: {} }),
      previewComment({ status: "failed", sha, urls, runUrl: "https://run" }),
      previewComment({ status: "removed", urls }),
    ]) {
      expect(body.startsWith(PREVIEW_COMMENT_MARKER)).toBe(true);
    }
  });

  test("a deployed Preview links both Workers and names the commit", () => {
    const body = previewComment({
      status: "deployed",
      sha,
      urls,
      deployments: {
        rooms: "https://abc-projects-rooms.acme.workers.dev",
        static: "https://def-projects-static.acme.workers.dev",
      },
    });

    expect(body).toContain(urls.static);
    expect(body).toContain(urls.rooms);
    expect(body).toContain("https://abc-projects-rooms.acme.workers.dev");
    expect(body).toContain("https://def-projects-static.acme.workers.dev");
    expect(body).toContain("0123456");
    expect(body).not.toContain("0123456789");
  });

  test("leaves out a per-deploy URL it doesn't have", () => {
    const body = previewComment({ status: "deployed", sha, urls, deployments: {} });

    expect(body).toContain(urls.static);
    expect(body).not.toContain("undefined");
  });

  test("a failed deploy says so, links the run, and warns the links may be stale", () => {
    const body = previewComment({ status: "failed", sha, urls, runUrl: "https://run/1" });

    expect(body).toMatch(/failed/i);
    expect(body).toContain("https://run/1");
    expect(body).toContain("0123456");
    expect(body).toMatch(/older commit/i);
  });

  test("a removed Preview says so and links nothing live", () => {
    const body = previewComment({ status: "removed", urls });

    expect(body).toMatch(/removed/i);
    expect(body).toContain(urls.name);
    expect(body).not.toContain(urls.static);
  });

  test("only a removed Preview carries the removed marker", () => {
    expect(previewComment({ status: "removed", urls })).toContain(PREVIEW_REMOVED_MARKER);
    expect(previewComment({ status: "deployed", sha, urls, deployments: {} })).not.toContain(
      PREVIEW_REMOVED_MARKER,
    );
    expect(previewComment({ status: "failed", sha, urls, runUrl: "https://run" })).not.toContain(
      PREVIEW_REMOVED_MARKER,
    );
  });

  test("a removed Preview says how to deploy it again", () => {
    expect(previewComment({ status: "removed", urls })).toContain("`preview` label");
  });
});
