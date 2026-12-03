import { describe, expect, test } from "bun:test";

import { builtFiles, checkPackageExports } from "./package-exports";
import type { ExportsPackage } from "./package-exports";

const BROWSER = ["src/*.ts", "src/*.tsx", "!src/*.test.ts", "!src/*.test.tsx"];
const NODE = ["src/**/*.ts", "!src/**/*.test.ts"];

const duck = (name: string) => ({
  [`./${name}`]: { types: `./dist/${name}.d.ts`, import: `./dist/${name}.js` },
});

const pkg = (overrides: Partial<ExportsPackage>): ExportsPackage => ({
  name: "@projects/demo",
  exports: {},
  files: [],
  entryPatterns: BROWSER,
  copied: [],
  unexported: [],
  ...overrides,
});

describe("builtFiles", () => {
  test("the browser preset builds only top-level non-test sources", () => {
    const files = ["src/engine.ts", "src/app.tsx", "src/engine.test.ts", "src/seat/seat.tsx"];

    expect(builtFiles(files, BROWSER)).toEqual(["dist/engine.js", "dist/app.js"]);
  });

  test("the node preset keeps subfolders under dist", () => {
    const files = ["src/index.ts", "src/lib/orpc.ts", "src/lib/orpc.test.ts"];

    expect(builtFiles(files, NODE)).toEqual(["dist/index.js", "dist/lib/orpc.js"]);
  });

  test("outputs are relative to the entries' common folder, as tsdown names them", () => {
    expect(builtFiles(["src/a/one.ts", "src/a/two.ts"], ["src/a/*.ts"])).toEqual([
      "dist/one.js",
      "dist/two.js",
    ]);
  });
});

describe("checkPackageExports", () => {
  test("passes when every top-level source has a built export", () => {
    const files = ["src/engine.ts", "src/app.tsx", "src/engine.test.ts", "src/styles.css"];
    const exports = { "./styles.css": "./src/styles.css", ...duck("engine"), ...duck("app") };

    expect(checkPackageExports(pkg({ files, exports }))).toEqual([]);
  });

  test("fails when an export points at a dist file the build doesn't produce", () => {
    const files = ["src/engine.ts", "src/seat/seat.tsx"];
    const exports = { ...duck("engine"), ...duck("seat/seat") };

    expect(checkPackageExports(pkg({ files, exports }))).toEqual([
      '@projects/demo: "./seat/seat" points at ./dist/seat/seat.js, which the build does not produce',
    ]);
  });

  test("fails when a types target has no source to emit it from", () => {
    const files = ["src/engine.ts"];
    const exports = { "./engine": { types: "./dist/engin.d.ts", import: "./dist/engine.js" } };

    expect(checkPackageExports(pkg({ files, exports }))).toEqual([
      '@projects/demo: "./engine" points at ./dist/engin.d.ts, which the build does not produce',
    ]);
  });

  test("fails when an export points at a source file that doesn't exist", () => {
    const exports = { "./styles.css": "./src/styles.css" };

    expect(checkPackageExports(pkg({ exports }))).toEqual([
      '@projects/demo: "./styles.css" points at ./src/styles.css, which does not exist',
    ]);
  });

  test("accepts a dist file the build copies in", () => {
    const exports = { "./styles.css": "./dist/styles.css" };

    expect(checkPackageExports(pkg({ exports, copied: ["dist/styles.css"] }))).toEqual([]);
  });

  test("fails when a top-level source file has no export", () => {
    const files = ["src/engine.ts", "src/scoring.ts", "src/scoring.test.ts"];

    expect(checkPackageExports(pkg({ files, exports: duck("engine") }))).toEqual([
      '@projects/demo: src/scoring.ts has no export; add one (bun turbo gen export) or list it under "unexported" in package.json',
    ]);
  });

  test("allows a top-level file listed as unexported", () => {
    const files = ["src/engine.ts", "src/scoring.ts"];
    const checked = pkg({ files, exports: duck("engine"), unexported: ["src/scoring.ts"] });

    expect(checkPackageExports(checked)).toEqual([]);
  });

  test("fails on an unexported entry that is gone or exported after all", () => {
    const files = ["src/engine.ts"];

    const checked = pkg({
      files,
      exports: duck("engine"),
      unexported: ["src/engine.ts", "src/gone.ts"],
    });

    expect(checkPackageExports(checked)).toEqual([
      '@projects/demo: "unexported" lists src/engine.ts, which is exported',
      '@projects/demo: "unexported" lists src/gone.ts, which does not exist',
    ]);
  });

  test("a wildcard export covers every built file it matches", () => {
    const files = ["src/index.ts", "src/context.ts", "src/routers/todo.ts"];

    const exports = {
      ".": { types: "./dist/index.d.ts", import: "./dist/index.js" },
      "./*": { types: "./dist/*.d.ts", import: "./dist/*.js" },
    };

    expect(checkPackageExports(pkg({ files, exports, entryPatterns: NODE }))).toEqual([]);
  });

  test("fails on a wildcard export that matches nothing", () => {
    const exports = { "./*": { import: "./dist/*.js" } };

    expect(checkPackageExports(pkg({ exports }))).toEqual([
      '@projects/demo: "./*" points at ./dist/*.js, which the build does not produce',
    ]);
  });

  test("a string exports field names the package root", () => {
    const files = ["src/index.ts"];

    expect(checkPackageExports(pkg({ files, exports: "./dist/index.js" }))).toEqual([]);
  });
});
