/**
 * Where `bun pr-media` puts things, and how a capture's files group into
 * flows. A capture writes, per colour scheme:
 *
 *   <scheme>/<flow>/<NN-step>.png   one screenshot per step
 *   <scheme>/<flow>.webm            Playwright's recording of the flow
 *   <scheme>/<flow>.gif             made from the recording (needs ffmpeg)
 *
 * and publishing copies that tree to `pr-<N>/<label>/` on the `pr-media` branch.
 */

export const PR_MEDIA_BRANCH = "pr-media";

export const SCHEMES = ["light", "dark"] as const;

export type Scheme = (typeof SCHEMES)[number];

type PerScheme = { readonly light?: string; readonly dark?: string };

export type MediaStep = PerScheme & { readonly name: string };

export type MediaFlow = {
  readonly name: string;
  readonly steps: ReadonlyArray<MediaStep>;
  readonly gif: PerScheme;
  readonly video: PerScheme;
};

export function mediaFolder(pr: number, label: string): string {
  return `pr-${pr}/${label}`;
}

export function prOfFolder(folder: string): number | undefined {
  const match = /^pr-(\d+)$/.exec(folder);

  return match?.[1] === undefined ? undefined : Number(match[1]);
}

// Pinned to the publishing commit: the URL never changes under a comment,
// and GitHub's image proxy can't serve an older copy after a rerun.
export function rawUrl(repo: string, sha: string, path: string): string {
  const escaped = path.split("/").map(encodeURIComponent).join("/");

  return `https://raw.githubusercontent.com/${repo}/${sha}/${escaped}`;
}

export function stepTitle(step: string): string {
  const words = step.replace(/^\d+-/, "").replaceAll("-", " ");

  return words.charAt(0).toUpperCase() + words.slice(1);
}

const isScheme = (value: string): value is Scheme => SCHEMES.some((scheme) => scheme === value);

type MutableFlow = {
  steps: Map<string, { light?: string; dark?: string }>;
  gif: { light?: string; dark?: string };
  video: { light?: string; dark?: string };
};

function flowOf(flows: Map<string, MutableFlow>, name: string): MutableFlow {
  const existing = flows.get(name);

  if (existing !== undefined) {
    return existing;
  }

  const flow: MutableFlow = { steps: new Map(), gif: {}, video: {} };

  flows.set(name, flow);

  return flow;
}

// Files relative to a capture's root, in any order; anything outside the
// layout above is ignored.
export function groupMedia(files: ReadonlyArray<string>): ReadonlyArray<MediaFlow> {
  const flows = new Map<string, MutableFlow>();

  for (const file of files) {
    const [scheme = "", flowOrFile = "", step, ...rest] = file.split("/");

    if (!isScheme(scheme) || rest.length > 0) {
      continue;
    }

    const recording = step === undefined ? /^(.+)\.(gif|webm)$/.exec(flowOrFile) : null;

    if (recording?.[1] !== undefined) {
      const flow = flowOf(flows, recording[1]);

      flow[recording[2] === "gif" ? "gif" : "video"][scheme] = file;

      continue;
    }

    if (step === undefined || !step.endsWith(".png")) {
      continue;
    }

    const steps = flowOf(flows, flowOrFile).steps;
    const name = step.slice(0, -".png".length);

    steps.set(name, { ...steps.get(name), [scheme]: file });
  }

  return [...flows.entries()]
    .toSorted(([a], [b]) => a.localeCompare(b))
    .map(([name, flow]) => ({
      name,
      steps: [...flow.steps.entries()]
        .toSorted(([a], [b]) => a.localeCompare(b))
        .map(([step, schemes]) => Object.assign({ name: step }, schemes)),
      gif: flow.gif,
      video: flow.video,
    }));
}

// A small, palette-based GIF: 8 fps and 320px wide keep a minute-long flow
// to a few MB.
export function gifArgs(input: string, output: string): ReadonlyArray<string> {
  return [
    "-y",
    "-loglevel",
    "error",
    "-i",
    input,
    "-vf",
    "fps=8,scale=320:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse=dither=bayer",
    "-loop",
    "0",
    output,
  ];
}

// The `pr-media` branch only grows (deleting a folder keeps it in history),
// so one set is capped.
export const MAX_SET_BYTES = 25_000_000;

const mb = (bytes: number) => `${(bytes / 1_000_000).toFixed(1)} MB`;

export function oversized(
  files: ReadonlyArray<{ readonly path: string; readonly bytes: number }>,
  cap: number,
): string | undefined {
  const total = files.reduce((sum, file) => sum + file.bytes, 0);

  if (total <= cap) {
    return undefined;
  }

  const biggest = files
    .toSorted((a, b) => b.bytes - a.bytes)
    .slice(0, 5)
    .map((file) => `  ${mb(file.bytes)}  ${file.path}`);

  return [
    `This set is ${mb(total)}, over the ${mb(cap)} cap. Capture fewer flows (--grep) or shorten them. Biggest files:`,
    ...biggest,
  ].join("\n");
}

export type IssueState = "open" | "closed";

export function closedFolders(
  folders: ReadonlyArray<string>,
  states: ReadonlyMap<number, IssueState>,
): ReadonlyArray<string> {
  return folders.filter((folder) => {
    const pr = prOfFolder(folder);

    return pr !== undefined && states.get(pr) === "closed";
  });
}

const FFMPEG_INSTALL: Readonly<Partial<Record<NodeJS.Platform, string>>> = {
  darwin: "brew install ffmpeg",
  linux: "sudo apt install ffmpeg (or your distro's package)",
  win32: "winget install ffmpeg",
};

// Printed when ffmpeg isn't on PATH: screenshots still work, GIFs don't.
export function ffmpegMissing(platform: NodeJS.Platform): string {
  const install =
    FFMPEG_INSTALL[platform] ?? "install ffmpeg from https://ffmpeg.org/download.html";

  return `ffmpeg isn't installed, so this set has screenshots and recordings but no GIFs. To make GIFs: ${install}, then rerun.`;
}
