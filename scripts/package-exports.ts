/**
 * Pure core of `check-exports.ts`: does a package's `package.json#exports`
 * agree with what its build produces?
 *
 * Built files are derived from the package's sources and its tsdown entry
 * patterns, the way tsdown names them, so the check runs without a build.
 * `.d.ts` targets come from tsc, which emits one per source under `src/`.
 */
import path from "node:path";
import { z } from "zod";

/** A `package.json#exports` value: a target, a condition/subpath map, or fallbacks. */
export type ExportsValue =
  | string
  | null
  | Array<ExportsValue>
  | { readonly [key: string]: ExportsValue };

export const exportsSchema: z.ZodType<ExportsValue> = z.lazy(() =>
  z.union([z.string(), z.null(), z.array(exportsSchema), z.record(z.string(), exportsSchema)]),
);

export type ExportsPackage = {
  name: string;
  /** `package.json#exports`, as parsed. */
  exports: ExportsValue;
  /** Every file in the package, relative to its root, `/`-separated. */
  files: Array<string>;
  /** tsdown `entry` patterns (`!` negates); empty when there is no tsdown build. */
  entryPatterns: Array<string>;
  /** Files tsdown's `copy` puts in place, e.g. `dist/styles.css`. */
  copied: Array<string>;
  /** Top-level sources that deliberately have no export (`package.json#unexported`). */
  unexported: Array<string>;
};

type Target = { subpath: string; target: string };

const SOURCE = /\.tsx?$/;
const TEST = /\.(test|spec)\.tsx?$/;

const matchesEntry = (file: string, patterns: Array<string>): boolean => {
  const included = patterns.some((p) => !p.startsWith("!") && new Bun.Glob(p).match(file));

  return (
    included && !patterns.some((p) => p.startsWith("!") && new Bun.Glob(p.slice(1)).match(file))
  );
};

/** tsdown names each output after the entry's path below the entries' common folder. */
const commonFolder = (files: Array<string>): string => {
  if (files.length === 1) {
    return path.posix.dirname(files[0] ?? "");
  }

  const split = files.map((file) => file.split("/"));
  const first = split[0] ?? [];
  const shared = first.findIndex((part, i) => split.some((parts) => parts[i] !== part));

  return first.slice(0, shared === -1 ? first.length : shared).join("/");
};

const jsOutput = (file: string, base: string): string =>
  `dist/${path.posix.relative(base, file).replace(SOURCE, ".js")}`;

/** The `.js` files tsdown writes for these entry patterns. */
export const builtFiles = (files: Array<string>, entryPatterns: Array<string>): Array<string> => {
  const entries = files.filter((file) => SOURCE.test(file) && matchesEntry(file, entryPatterns));
  const base = commonFolder(entries);

  return entries.map((file) => jsOutput(file, base));
};

const declarations = (files: Array<string>): Array<string> =>
  files.flatMap((file) =>
    file.startsWith("src/") && SOURCE.test(file) && !TEST.test(file)
      ? [`dist/${file.slice("src/".length).replace(SOURCE, ".d.ts")}`]
      : [],
  );

const collectTargets = (subpath: string, value: ExportsValue): Array<Target> => {
  if (value === null) {
    return [];
  }

  if (Array.isArray(value)) {
    return value.flatMap((item) => collectTargets(subpath, item));
  }

  if (value instanceof Object) {
    return Object.entries(value).flatMap(([key, item]) =>
      collectTargets(key.startsWith(".") ? key : subpath, item),
    );
  }

  return [{ subpath, target: value }];
};

const escape = (text: string): string => text.replaceAll(/[.+?^${}()|[\]\\]/g, String.raw`\$&`);

/** Node's subpath patterns: `*` matches any string, `/` included. */
const targetMatches = (target: string, file: string): boolean =>
  new RegExp(`^${target.split("*").map(escape).join(".*")}$`).test(`./${file}`);

const isTopLevelSource = (file: string): boolean =>
  /^src\/[^/]+\.tsx?$/.test(file) && !TEST.test(file) && !file.endsWith(".d.ts");

export const checkPackageExports = (pkg: ExportsPackage): Array<string> => {
  const built = builtFiles(pkg.files, pkg.entryPatterns);
  const produced = [...built, ...declarations(pkg.files), ...pkg.copied];
  const targets = collectTargets(".", pkg.exports);
  const problems: Array<string> = [];

  for (const { subpath, target } of targets) {
    const inDist = target.startsWith("./dist/");
    const candidates = inDist ? produced : pkg.files;

    if (!candidates.some((file) => targetMatches(target, file))) {
      const why = inDist ? "the build does not produce" : "does not exist";

      problems.push(`${pkg.name}: "${subpath}" points at ${target}, which ${why}`);
    }
  }

  const exported = (file: string): boolean => {
    const output = jsOutput(file, "src");

    return targets.some(({ target }) => targetMatches(target, output));
  };

  for (const file of pkg.files.filter(isTopLevelSource)) {
    if (!pkg.unexported.includes(file) && !exported(file)) {
      problems.push(
        `${pkg.name}: ${file} has no export; add one (bun turbo gen export) or list it under "unexported" in package.json`,
      );
    }
  }

  for (const file of pkg.unexported) {
    if (!pkg.files.includes(file)) {
      problems.push(`${pkg.name}: "unexported" lists ${file}, which does not exist`);
    } else if (exported(file)) {
      problems.push(`${pkg.name}: "unexported" lists ${file}, which is exported`);
    }
  }

  return problems;
};
