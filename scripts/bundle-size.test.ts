import { describe, expect, test } from "bun:test";

import { assetKey, compareApp, renderBundleSection } from "./bundle-size";

const KB = 1024;

describe("assetKey", () => {
  test("drops the content hash so a rebuilt asset keeps its name", () => {
    expect(assetKey("assets/royalty.m._slug-f487pg8q.js")).toBe("assets/royalty.m._slug.js");
    expect(assetKey("assets/index-Bpi_-L-b.css")).toBe("assets/index.css");
  });

  test("leaves an unhashed name alone", () => {
    expect(assetKey("sw.js")).toBe("sw.js");
  });
});

describe("compareApp", () => {
  test("totals JS and CSS and lists assets that changed by 1 kB or more, largest first", () => {
    const result = compareApp(
      "static",
      { "a.js": 10 * KB, "b.js": 5 * KB, "c.css": 2 * KB, "tiny.js": 100 },
      { "a.js": 12 * KB, "b.js": 5 * KB, "c.css": 2 * KB, "tiny.js": 600, "new.js": 4 * KB },
    );

    expect(result.js).toEqual({ before: 15 * KB + 100, after: 21 * KB + 600 });
    expect(result.css).toEqual({ before: 2 * KB, after: 2 * KB });
    expect(result.changes.map((c) => c.asset)).toEqual(["new.js", "a.js"]);
  });
});

describe("renderBundleSection", () => {
  test("says there's nothing to compare when main has no sizes", () => {
    const markdown = renderBundleSection(undefined, { static: { "a.js": 2 * KB } });

    expect(markdown).toContain("No sizes recorded for main yet");
    expect(markdown).toContain("static 2.0 kB JS");
  });

  test("shows each app's totals with the change from main", () => {
    const markdown = renderBundleSection(
      { static: { "a.js": 100 * KB, "a.css": 10 * KB } },
      { static: { "a.js": 102 * KB, "a.css": 10 * KB } },
    );

    expect(markdown).toContain("| static | 102.0 kB (+2.0 kB) | 10.0 kB (±0) |");
    expect(markdown).toContain("| static | `a.js` | 100.0 kB | 102.0 kB | +2.0 kB |");
    expect(markdown).not.toContain("⚠️");
  });

  test("warns when JS grows by more than 5%", () => {
    const markdown = renderBundleSection(
      { web: { "a.js": 20 * KB } },
      { web: { "a.js": 22 * KB } },
    );

    expect(markdown).toContain("### ⚠️ Bundle size");
  });

  test("marks new and removed assets", () => {
    const markdown = renderBundleSection(
      { web: { "old.js": 3 * KB } },
      { web: { "new.js": 3 * KB } },
    );

    expect(markdown).toContain("| web | `new.js` | new | 3.0 kB | +3.0 kB |");
    expect(markdown).toContain("| web | `old.js` | 3.0 kB | removed | −3.0 kB |");
  });

  test("says so when no asset changed by 1 kB", () => {
    const sizes = { web: { "a.js": 3 * KB } };

    expect(renderBundleSection(sizes, sizes)).toContain("No asset changed by 1 kB or more.");
  });
});
