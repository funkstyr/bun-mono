import { describe, expect, test } from "bun:test";

import { PREVIEW_WORKERS, previewName, previewUrls } from "./preview-name";

const DNS_LABEL = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;

const labels = (name: string) => PREVIEW_WORKERS.map((worker) => `${name}-${worker}`);

describe("previewName", () => {
  test("names a PR's Preview after its number", () => {
    expect(previewName({ pr: 157 })).toBe("pr-157");
  });

  test.each([0, -3, 1.5, Number.NaN])("refuses PR number %p", (pr) => {
    expect(() => previewName({ pr })).toThrow();
  });

  test.each([
    ["issue/158-wildcard-origins", "br-issue-158-wildcard-origins"],
    ["feat/Royalty_Tribute", "br-feat-royalty-tribute"],
    ["--fix//double__symbols--", "br-fix-double-symbols"],
    ["main", "br-main"],
  ])("sanitizes branch %p to %p", (branch, name) => {
    expect(previewName({ branch })).toBe(name);
  });

  test("keeps branch and PR names apart, even for a branch called pr-157", () => {
    expect(previewName({ branch: "pr-157" })).not.toBe(previewName({ pr: 157 }));
  });

  test("gives a branch with no usable characters a valid name", () => {
    const name = previewName({ branch: "___" });

    expect(name).toMatch(/^br-[a-z0-9]+$/);
  });

  test("refuses an empty branch", () => {
    expect(() => previewName({ branch: "" })).toThrow();
  });

  test("shortens a long branch so every Worker label is a valid DNS label", () => {
    const name = previewName({ branch: `feat/${"very-long-branch-name-".repeat(6)}end` });

    for (const label of labels(name)) {
      expect(label.length).toBeLessThanOrEqual(63);
      expect(label).toMatch(DNS_LABEL);
    }
  });

  test("keeps two long branches with the same prefix apart", () => {
    const prefix = `feat/${"shared-prefix-".repeat(5)}`;

    expect(previewName({ branch: `${prefix}one` })).not.toBe(
      previewName({ branch: `${prefix}two` }),
    );
  });

  test("names the same branch the same way every time", () => {
    const branch = `feat/${"again-".repeat(12)}`;

    expect(previewName({ branch })).toBe(previewName({ branch }));
  });
});

describe("previewUrls", () => {
  test("builds both Workers' Preview URLs on the given workers.dev subdomain", () => {
    expect(previewUrls({ pr: 157 }, "acme")).toEqual({
      name: "pr-157",
      rooms: "https://pr-157-projects-rooms.acme.workers.dev",
      static: "https://pr-157-projects-static.acme.workers.dev",
    });
  });

  test.each(["", "acme.example", "Acme", "acme/x"])("refuses subdomain %p", (subdomain) => {
    expect(() => previewUrls({ pr: 1 }, subdomain)).toThrow();
  });
});
