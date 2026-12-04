/**
 * Names a Preview (a Cloudflare Workers Preview of the static site and the
 * rooms-worker) and builds its URLs. Pure: the PR Preview workflow and
 * `bun preview` both call it, so a PR or branch always maps to one Preview.
 *
 * A PR is `pr-<N>`; a branch is `br-<sanitized>`, so the two never collide.
 * workers.dev serves a Preview at `<name>-<worker>.<subdomain>.workers.dev`,
 * and `<name>-<worker>` must fit one 63-character DNS label: a branch name
 * too long for that is cut and given a hash of the full branch, so two long
 * branches sharing a prefix still get different Previews.
 */

export const PREVIEW_WORKERS = ["projects-rooms", "projects-static"] as const;

type PreviewWorker = (typeof PREVIEW_WORKERS)[number];

type PreviewSource = { readonly pr: number } | { readonly branch: string };

type PreviewUrls = {
  readonly name: string;
  readonly rooms: string;
  readonly static: string;
};

const DNS_LABEL_MAX = 63;
const HASH_LENGTH = 6;
const SUBDOMAIN = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;

const longestWorker = Math.max(...PREVIEW_WORKERS.map((worker) => worker.length));

// Room for the name once `-<worker>` is appended for the longest Worker.
const NAME_MAX = DNS_LABEL_MAX - longestWorker - 1;

export function previewName(source: PreviewSource): string {
  if ("pr" in source) {
    if (!Number.isSafeInteger(source.pr) || source.pr < 1) {
      throw new Error(`Not a PR number: ${source.pr}`);
    }

    return `pr-${source.pr}`;
  }

  if (source.branch === "") {
    throw new Error("No branch to name a Preview after");
  }

  return branchName(source.branch);
}

export function previewUrls(source: PreviewSource, subdomain: string): PreviewUrls {
  if (!SUBDOMAIN.test(subdomain)) {
    throw new Error(`Not a workers.dev subdomain: ${JSON.stringify(subdomain)}`);
  }

  const name = previewName(source);

  return {
    name,
    rooms: workerUrl(name, "projects-rooms", subdomain),
    static: workerUrl(name, "projects-static", subdomain),
  };
}

function branchName(branch: string): string {
  const slug = branch
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/^-+|-+$/g, "");

  const full = `br-${slug}`;

  if (slug !== "" && full.length <= NAME_MAX) {
    return full;
  }

  const hash = shortHash(branch);
  const kept = full.slice(0, NAME_MAX - HASH_LENGTH - 1).replace(/-+$/, "");

  return `${kept}-${hash}`;
}

function workerUrl(name: string, worker: PreviewWorker, subdomain: string): string {
  return `https://${name}-${worker}.${subdomain}.workers.dev`;
}

// FNV-1a: stable across runtimes and runs, which is all a name suffix needs.
function shortHash(value: string): string {
  let hash = 0x81_1c_9d_c5;

  for (const char of value) {
    hash ^= char.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 0x01_00_01_93) >>> 0;
  }

  return hash.toString(36).padStart(HASH_LENGTH, "0").slice(-HASH_LENGTH);
}

// CLI (the Preview workflow): writes `name=`, `rooms=` and `static=` lines
// for `$GITHUB_OUTPUT`, for `PR_NUMBER` when set, else `PREVIEW_BRANCH`, on
// `CLOUDFLARE_WORKERS_SUBDOMAIN`.
if (import.meta.main) {
  const pr = process.env["PR_NUMBER"];

  const urls = previewUrls(
    pr ? { pr: Number(pr) } : { branch: process.env["PREVIEW_BRANCH"] ?? "" },
    process.env["CLOUDFLARE_WORKERS_SUBDOMAIN"] ?? "",
  );

  console.log(`name=${urls.name}\nrooms=${urls.rooms}\nstatic=${urls.static}`);
}
