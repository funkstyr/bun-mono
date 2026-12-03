// Pure bundle-size comparison and its section of the PR quality report.
// scripts/bundle-report.ts measures the built assets and writes the section;
// CI keeps main's sizes as an artifact to compare a PR against.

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

/** A total JS growth past either limit gets a warning mark. */
const WARN_GROWTH_BYTES = 10 * KB;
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

function signedKb(bytes: number): string {
  const text = kb(Math.abs(bytes));

  if (Math.abs(bytes) < KB / 10) {
    return "±0";
  }

  return bytes < 0 ? `−${text}` : `+${text}`;
}

function grewTooMuch({ before, after }: { before: number; after: number }): boolean {
  const growth = after - before;

  return growth > WARN_GROWTH_BYTES || (before > 0 && growth / before > WARN_GROWTH_RATIO);
}

function totalCell(total: { before: number; after: number }): string {
  return `${kb(total.after)} (${signedKb(total.after - total.before)})`;
}

function changeRow(app: string, { asset, before, after }: AssetChange): string {
  const was = before === 0 ? "new" : kb(before);
  const now = after === 0 ? "removed" : kb(after);

  return `| ${app} | \`${asset}\` | ${was} | ${now} | ${signedKb(after - before)} |`;
}

/** `base` is undefined when main has no recorded sizes yet. */
export function renderBundleSection(base: BundleSizes | undefined, current: BundleSizes): string {
  if (base === undefined) {
    const totals = Object.entries(current).map(
      ([app, sizes]) => `${app} ${kb(sum(sizes, ".js"))} JS, ${kb(sum(sizes, ".css"))} CSS`,
    );

    return [
      "### Bundle size",
      "",
      `No sizes recorded for main yet, so nothing to compare. Gzipped now: ${totals.join("; ")}.`,
      "",
    ].join("\n");
  }

  const apps = Object.keys(current)
    .toSorted()
    .map((app) => compareApp(app, base[app] ?? {}, current[app] ?? {}));

  const warn = apps.some((a) => grewTooMuch(a.js));
  const changes = apps.flatMap((a) => a.changes.map((c) => changeRow(a.app, c)));

  const changeSection =
    changes.length === 0
      ? ["No asset changed by 1 kB or more."]
      : [
          "| app | asset | main | this PR | change |",
          "| --- | --- | ---: | ---: | ---: |",
          ...changes.slice(0, MAX_LISTED),
          ...(changes.length > MAX_LISTED ? [`\n…and ${changes.length - MAX_LISTED} more.`] : []),
        ];

  return [
    `### ${warn ? "⚠️ " : ""}Bundle size (gzipped, vs main)`,
    "",
    "| app | JS | CSS |",
    "| --- | ---: | ---: |",
    ...apps.map((a) => `| ${a.app} | ${totalCell(a.js)} | ${totalCell(a.css)} |`),
    "",
    ...changeSection,
    "",
    ...(warn
      ? [
          `<sub>⚠️ JS grew by more than ${kb(WARN_GROWTH_BYTES)} or ${WARN_GROWTH_RATIO * 100}%. ` +
            "Worth checking for a dependency that should be lazy-loaded.</sub>",
          "",
        ]
      : []),
  ].join("\n");
}
