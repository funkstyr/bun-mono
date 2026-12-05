import { describe, expect, test } from "bun:test";

import { assetKey, compareApp, overBudget, renderBundleSection, signedKb } from "./bundle-size";
import type { BundleSizes } from "./bundle-size";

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

describe("signedKb", () => {
  test("points up or down, and reads ±0 under 0.1 kB", () => {
    expect(signedKb(2 * KB)).toBe("▲2.0 kB");
    expect(signedKb(-3 * KB)).toBe("▼3.0 kB");
    expect(signedKb(50)).toBe("±0");
  });
});

const render = (
  base: BundleSizes | undefined,
  current: BundleSizes,
  bundleOk = false,
  baseIsPrBase = true,
) => renderBundleSection({ base, current, bundleOk, baseIsPrBase });

describe("renderBundleSection", () => {
  test("says there's nothing to compare when main has no sizes", () => {
    const section = render(undefined, { static: { "a.js": 2 * KB } });

    expect(section.status).toBe("pass");
    expect(section.body).toContain("no sizes recorded for main yet");
    expect(section.body).toContain("static 2.0 kB JS");
  });

  test("is one line when no asset changed by 1 kB", () => {
    const sizes = { static: { "a.js": 3 * KB }, web: { "b.js": 5 * KB } };
    const section = render(sizes, sizes);

    expect(section.status).toBe("pass");
    expect(section.detail).toBe("±0");
    expect(section.body).toBe(
      "**Bundle** (gzipped JS): static 3.0 kB, web 5.0 kB. No asset changed by 1 kB or more against main.\n",
    );
  });

  test("lists what grew, with the totals and their change from main", () => {
    const section = render(
      { static: { "a.js": 100 * KB, "a.css": 10 * KB } },
      { static: { "a.js": 102 * KB, "a.css": 10 * KB } },
    );

    expect(section.status).toBe("pass");
    expect(section.detail).toBe("▲2.0 kB");
    expect(section.body).toContain("static JS 102.0 kB (▲2.0 kB), CSS 10.0 kB (±0)");
    expect(section.body).toContain("| static | `a.js` | 100.0 kB | 102.0 kB | ▲2.0 kB |");
    expect(section.body).not.toContain("⚠️");
  });

  test("warns when JS grows by more than 5% but stays within the budget", () => {
    const section = render({ web: { "a.js": 20 * KB } }, { web: { "a.js": 22 * KB } });

    expect(section.status).toBe("warn");
    expect(section.body).toContain("⚠️ JS grew by more than 5%");
  });

  test("marks new and removed assets", () => {
    const section = render({ web: { "old.js": 3 * KB } }, { web: { "new.js": 3 * KB } });

    expect(section.body).toContain("| web | `new.js` | new | 3.0 kB | ▲3.0 kB |");
    expect(section.body).toContain("| web | `old.js` | 3.0 kB | removed | ▼3.0 kB |");
  });
});

describe("the bundle budget", () => {
  const base = { web: { "a.js": 500 * KB, "b.js": 100 * KB } };
  const grown = { web: { "a.js": 509 * KB, "b.js": 103 * KB } };

  test("allows exactly 10 kB of growth", () => {
    const atBudget = { web: { "a.js": 510 * KB, "b.js": 100 * KB } };

    expect(render(base, atBudget).status).toBe("pass");
  });

  test("fails past 10 kB without bundle-ok, naming the asset that grew most and the override", () => {
    const section = render(base, grown);

    expect(overBudget([compareApp("web", base.web, grown.web)])).toEqual([
      {
        app: "web",
        growth: 12 * KB,
        biggest: { asset: "a.js", before: 500 * KB, after: 509 * KB },
      },
    ]);
    expect(section.status).toBe("fail");
    expect(section.detail).toBe("▲12.0 kB");
    expect(section.body).toContain(
      "❌ **web** JS grew 12.0 kB, over the 10.0 kB budget, most in `a.js` (▲9.0 kB).",
    );
    expect(section.body).toContain("add the `bundle-ok` label and re-run the `check` job");
  });

  // Right after a merge, main's run for the PR's base may not have recorded
  // sizes yet; an older run would charge the PR for that merge's growth.
  test("only warns when main's sizes are from an older commit than the PR's base", () => {
    const section = render(base, grown, false, false);

    expect(section.status).toBe("warn");
    expect(section.body).toContain("compared with an older main run");
    expect(section.body).not.toContain("add the `bundle-ok` label");
  });

  test("passes with a warning when the PR has bundle-ok", () => {
    const section = render(base, grown, true);

    expect(section.status).toBe("warn");
    expect(section.body).toContain("Accepted with the `bundle-ok` label.");
  });
});
