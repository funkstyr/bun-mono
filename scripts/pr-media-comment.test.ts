import { describe, expect, test } from "bun:test";

import { prMediaComment, prMediaMarker } from "./pr-media-comment";
import type { MediaFlow } from "./pr-media-files";

const solo: MediaFlow = {
  name: "royalty-solo",
  steps: [
    {
      name: "01-deal",
      light: "light/royalty-solo/01-deal.png",
      dark: "dark/royalty-solo/01-deal.png",
    },
    { name: "02-card-selected", light: "light/royalty-solo/02-card-selected.png" },
  ],
  gif: { light: "light/royalty-solo.gif", dark: "dark/royalty-solo.gif" },
  video: { light: "light/royalty-solo.webm", dark: "dark/royalty-solo.webm" },
};

const base = {
  label: "before",
  repo: "acme/projects",
  mediaSha: "feedface",
  sourceSha: "0123456789abcdef",
  folder: "pr-228/before",
  flows: [solo],
  gifsMissing: false,
} as const;

const RAW = "https://raw.githubusercontent.com/acme/projects/feedface/pr-228/before";

describe("prMediaMarker", () => {
  test("is one per label, so a before and an after set live side by side", () => {
    expect(prMediaMarker("before")).toBe("<!-- pr-media:before -->");
    expect(prMediaMarker("after")).not.toBe(prMediaMarker("before"));
  });
});

describe("prMediaComment", () => {
  test("starts with its label's marker, so a rerun replaces it", () => {
    expect(prMediaComment(base).startsWith(prMediaMarker("before"))).toBe(true);
  });

  test("shows each step's light and dark screenshots inline, from the media commit", () => {
    const body = prMediaComment(base);

    expect(body).toContain("### Royalty solo");
    expect(body).toContain(`<img src="${RAW}/light/royalty-solo/01-deal.png"`);
    expect(body).toContain(`<img src="${RAW}/dark/royalty-solo/01-deal.png"`);
    expect(body).toMatch(/\| Deal \|/);
    expect(body).toMatch(/\| Card selected \|/);
  });

  test("leaves a cell empty when a scheme has no screenshot for a step", () => {
    const row = prMediaComment(base)
      .split("\n")
      .find((line) => line.startsWith("| Card selected"));

    expect(row?.endsWith("| — |")).toBe(true);
  });

  test("shows each GIF inline and links the recordings", () => {
    const body = prMediaComment(base);

    expect(body).toContain(`<img src="${RAW}/light/royalty-solo.gif"`);
    expect(body).toContain(`[light](${RAW}/light/royalty-solo.webm)`);
    expect(body).toContain(`[dark](${RAW}/dark/royalty-solo.webm)`);
  });

  test("says when GIFs weren't made because ffmpeg is missing", () => {
    const body = prMediaComment({
      ...base,
      gifsMissing: true,
      flows: [{ ...solo, gif: {} }],
    });

    expect(body).toMatch(/no GIFs.*ffmpeg/i);
    expect(body).not.toContain(".gif");
  });

  test("names the commit it captured and how to rerun or remove it", () => {
    const body = prMediaComment(base);

    expect(body).toContain("0123456");
    expect(body).not.toContain("0123456789");
    expect(body).toContain("bun pr-media --pr 228 --label before");
    expect(body).toContain("bun pr-media:delete --pr 228");
  });

  test("alt text names the step and scheme", () => {
    expect(prMediaComment(base)).toContain('alt="Deal (dark)"');
  });
});
