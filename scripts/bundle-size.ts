// Pure bundle-size comparison, the bundle budget, and its section of the PR
// quality report. scripts/bundle-report.ts measures the built assets and
// writes the section; CI keeps main's sizes as an artifact to compare a PR
// against.
import { FAIL, WARN } from "./quality-section";
import type { Section, Status } from "./quality-section";

/** Gzipped bytes per asset, keyed by its name without the content hash. */
export type AppSizes = Record<string, number>;

/** One entry per app, e.g. `static` or `web`. */
export type BundleSizes = Record<string, AppSizes>;

export type AssetChange = { asset: string; before: number; after: number };

export type AppComparison = {
  app: string;
  js: { before: number; after: number };
  css: { before: number; after: number };
  changes: ReadonlyArray<AssetChange>;
};

const KB = 1024;

/** An asset change smaller than this isn't listed. */
const LISTED_CHANGE_BYTES = KB;

/** An app's gzipped JS may grow this much against main before `check` fails. */
export const BUDGET_BYTES = 10 * KB;

/** The label that accepts growth past the budget. */
export const BUNDLE_OK_LABEL = "bundle-ok";

/** JS growth past this share, though within the budget, gets a warning. */
const WARN_GROWTH_RATIO = 0.05;

const MAX_LISTED = 10;

// Vite and Rolldown append `-<8 char hash>` before the extension.
const HASH = /-[\w-]{8}(?=\.(?:js|css)$)/;

export function assetKey(path: string): string {
  return path.replace(HASH, "");
}

const sum = (sizes: AppSizes, ext: string): number =>
  Object.entries(sizes)
    .filter(([asset]) => asset.endsWith(ext))
    .reduce((total, [, bytes]) => total + bytes, 0);

export function compareApp(app: string, before: AppSizes, after: AppSizes): AppComparison {
  const assets = [...new Set([...Object.keys(before), ...Object.keys(after)])];

  const changes = assets
    .flatMap((asset) => {
      const change = { asset, before: before[asset] ?? 0, after: after[asset] ?? 0 };

      return Math.abs(change.after - change.before) >= LISTED_CHANGE_BYTES ? [change] : [];
    })
    .toSorted((a, b) => Math.abs(b.after - b.before) - Math.abs(a.after - a.before));

  return {
    app,
    js: { before: sum(before, ".js"), after: sum(after, ".js") },
    css: { before: sum(before, ".css"), after: sum(after, ".css") },
    changes,
  };
}

export function kb(bytes: number): string {
  return `${(bytes / KB).toFixed(1)} kB`;
}

/** `▲1.2 kB`, `▼0.4 kB`, or `±0` under 0.1 kB. */
export function signedKb(bytes: number): string {
  if (Math.abs(bytes) < KB / 10) {
    return "±0";
  }

  return `${bytes < 0 ? "▼" : "▲"}${kb(Math.abs(bytes))}`;
}

const growth = ({ before, after }: { before: number; after: number }): number => after - before;

export type BudgetOverrun = { app: string; growth: number; biggest: AssetChange | undefined };

/** Apps whose gzipped JS grew past the budget, with the asset that grew most. */
export function overBudget(apps: ReadonlyArray<AppComparison>): Array<BudgetOverrun> {
  return apps.flatMap((a) => {
    if (growth(a.js) <= BUDGET_BYTES) {
      return [];
    }

    const js = a.changes.filter((c) => c.asset.endsWith(".js"));

    return [
      {
        app: a.app,
        growth: growth(a.js),
        biggest: js.toSorted((x, y) => growth(y) - growth(x))[0],
      },
    ];
  });
}

function grewNoticeably(js: { before: number; after: number }): boolean {
  return js.before > 0 && growth(js) / js.before > WARN_GROWTH_RATIO;
}

function changeRow(app: string, { asset, before, after }: AssetChange): string {
  const was = before === 0 ? "new" : kb(before);
  const now = after === 0 ? "removed" : kb(after);

  return `| ${app} | \`${asset}\` | ${was} | ${now} | ${signedKb(after - before)} |`;
}

function overrunLine(
  { app, growth: grew, biggest }: BudgetOverrun,
  bundleOk: boolean,
  baseIsPrBase: boolean,
): string {
  const over = `**${app}** JS grew ${kb(grew)}, over the ${kb(BUDGET_BYTES)} budget`;

  const most =
    biggest === undefined ? "" : `, most in \`${biggest.asset}\` (${signedKb(growth(biggest))})`;

  if (bundleOk) {
    return `${WARN} ${over}${most}. Accepted with the \`${BUNDLE_OK_LABEL}\` label.`;
  }

  if (!baseIsPrBase) {
    return (
      `${WARN} ${over}${most}, compared with an older main run: main's sizes for this PR's ` +
      `base aren't recorded yet, so some of it may be another PR's. Re-run \`check\` once main's CI finishes.`
    );
  }

  return (
    `${FAIL} ${over}${most}. Lazy-load what you can; if the growth is intended, ` +
    `add the \`${BUNDLE_OK_LABEL}\` label and re-run the \`check\` job.`
  );
}

export type BundleInput = {
  /** main's sizes; undefined when main has no recorded sizes yet. */
  base: BundleSizes | undefined;
  current: BundleSizes;
  /** Whether the PR carries the `bundle-ok` label. */
  bundleOk: boolean;
  /**
   * Whether `base` was recorded for the PR's own base commit. When it's from
   * an older main run, growth includes merges since, so the budget only warns.
   */
  baseIsPrBase: boolean;
};

function section(status: Status, detail: string, lines: ReadonlyArray<string>): Section {
  return { kind: "section", name: "bundle", status, detail, body: [...lines, ""].join("\n") };
}

export function renderBundleSection({
  base,
  current,
  bundleOk,
  baseIsPrBase,
}: BundleInput): Section {
  if (base === undefined) {
    const totals = Object.entries(current).map(
      ([app, sizes]) => `${app} ${kb(sum(sizes, ".js"))} JS, ${kb(sum(sizes, ".css"))} CSS`,
    );

    return section("pass", "no base", [
      `**Bundle**: no sizes recorded for main yet. Gzipped now: ${totals.join("; ")}.`,
    ]);
  }

  const apps = Object.keys(current)
    .toSorted()
    .map((app) => compareApp(app, base[app] ?? {}, current[app] ?? {}));

  const overruns = overBudget(apps);
  const noticeable = apps.some((a) => grewNoticeably(a.js));
  const detail = signedKb(apps.reduce((total, a) => total + growth(a.js), 0));
  const changes = apps.flatMap((a) => a.changes.map((c) => changeRow(a.app, c)));
  const jsNow = apps.map((a) => `${a.app} ${kb(a.js.after)}`).join(", ");

  if (changes.length === 0) {
    return section("pass", detail, [
      `**Bundle** (gzipped JS): ${jsNow}. No asset changed by 1 kB or more against main.`,
    ]);
  }

  const totals = apps.map(
    (a) =>
      `${a.app} JS ${kb(a.js.after)} (${signedKb(growth(a.js))}), CSS ${kb(a.css.after)} (${signedKb(growth(a.css))})`,
  );

  const notes = [
    ...overruns.map((o) => overrunLine(o, bundleOk, baseIsPrBase)),
    ...(overruns.length === 0 && noticeable
      ? [
          `${WARN} JS grew by more than ${WARN_GROWTH_RATIO * 100}%: is there a dependency that should load lazily?`,
        ]
      : []),
  ];

  let status: Status = "pass";

  if (overruns.length > 0) {
    status = bundleOk || !baseIsPrBase ? "warn" : "fail";
  } else if (noticeable) {
    status = "warn";
  }

  return section(status, detail, [
    `**Bundle** (gzipped, vs main): ${totals.join("; ")}.`,
    "",
    "| app | asset | main | this PR | change |",
    "| --- | --- | ---: | ---: | ---: |",
    ...changes.slice(0, MAX_LISTED),
    ...(changes.length > MAX_LISTED ? [`\n…and ${changes.length - MAX_LISTED} more.`] : []),
    ...(notes.length > 0 ? ["", ...notes] : []),
  ]);
}
