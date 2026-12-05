/**
 * `bun pr-media` arguments: capture (and publish) a media set, or delete a
 * PR's folder from the `pr-media` branch. Pure, so `scripts/pr-media.ts`
 * only does the I/O.
 */

type CaptureArgs = {
  readonly command: "capture";
  readonly label: string;
  readonly publish: boolean;
  readonly pr?: number;
  readonly grep?: string;
};

// Built a field at a time: pr and grep are left out when not given.
type CaptureDraft = { -readonly [K in keyof CaptureArgs]: CaptureArgs[K] };

export type PrMediaArgs =
  | { readonly command: "help" }
  | CaptureArgs
  | { readonly command: "delete"; readonly pr: number }
  | { readonly command: "delete"; readonly closed: true };

export class PrMediaArgsError extends Error {}

export const PR_MEDIA_USAGE = `Usage:
  bun pr-media [--pr <N>] [--label <name>] [--grep <pattern>] [--no-publish]
  bun pr-media:delete --pr <N> | --closed

Captures every @pr-media Playwright spec (apps/e2e/tests/pr-media) on a phone,
in light and dark: PNG screenshots and a GIF of each flow (GIFs need ffmpeg).
Then publishes them to the orphan \`pr-media\` branch under pr-<N>/<label>/ and
posts or updates one comment on PR (or issue) #<N> showing them inline.

Options:
  --pr <N>          PR or issue to post on (default: the current branch's PR)
  --label <name>    names the set, e.g. before / after (default: after); one
                    comment per label, replaced on every run
  --grep <pattern>  capture only the flows whose title matches
  --no-publish      capture only; media stays in apps/e2e/pr-media-out/
  --closed          (delete) remove the folder of every closed PR or issue
  -h, --help        show this help`;

const LABEL = /^[a-z0-9][a-z0-9-]{0,31}$/;

const VALUE_OPTIONS = new Set(["--pr", "--label", "--grep"]);

function positiveInt(raw: string): number {
  const n = Number(raw);

  if (raw.trim() === "" || !Number.isSafeInteger(n) || n <= 0) {
    throw new PrMediaArgsError(`--pr must be a PR or issue number, got "${raw}"`);
  }

  return n;
}

// Splits `--name=value` and `--name value` into one map; flags map to "".
function readOptions(argv: ReadonlyArray<string>): Map<string, string> {
  const options = new Map<string, string>();

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] ?? "";
    const [name = "", inline] = arg.split(/=(.*)/s, 2);

    if (!VALUE_OPTIONS.has(name)) {
      options.set(arg, "");

      continue;
    }

    const value = inline ?? argv[++i];

    if (value === undefined) {
      throw new PrMediaArgsError(`${name} needs a value`);
    }

    options.set(name, value);
  }

  return options;
}

const CAPTURE_OPTIONS = new Set(["--pr", "--label", "--grep", "--no-publish"]);
const DELETE_OPTIONS = new Set(["--pr", "--closed"]);

export function parsePrMediaArgs(argv: ReadonlyArray<string>): PrMediaArgs {
  if (argv.includes("--help") || argv.includes("-h")) {
    return { command: "help" };
  }

  const [first] = argv;
  const command = first === "delete" || first === "capture" ? first : undefined;
  const options = readOptions(command === undefined ? argv : argv.slice(1));
  const allowed = command === "delete" ? DELETE_OPTIONS : CAPTURE_OPTIONS;

  for (const name of options.keys()) {
    if (!allowed.has(name)) {
      throw new PrMediaArgsError(
        name.startsWith("-")
          ? `Unknown or misplaced option ${name} for ${command ?? "capture"}`
          : `Unknown command "${name}"`,
      );
    }
  }

  const prRaw = options.get("--pr");
  const pr = prRaw === undefined ? undefined : positiveInt(prRaw);

  if (command === "delete") {
    const closed = options.has("--closed");

    if (closed && pr !== undefined) {
      throw new PrMediaArgsError("Give --pr or --closed, not both");
    }

    if (closed) {
      return { command, closed };
    }

    if (pr === undefined) {
      throw new PrMediaArgsError("delete needs --pr <N> or --closed");
    }

    return { command, pr };
  }

  const label = options.get("--label") ?? "after";

  if (!LABEL.test(label)) {
    throw new PrMediaArgsError(
      `--label must be lowercase letters, digits and dashes (it names a folder), got "${label}"`,
    );
  }

  const grep = options.get("--grep");

  const capture: CaptureDraft = {
    command: "capture",
    label,
    publish: !options.has("--no-publish"),
  };

  if (pr !== undefined) {
    capture.pr = pr;
  }

  if (grep !== undefined) {
    capture.grep = grep;
  }

  return capture;
}
