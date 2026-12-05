/**
 * The comment `bun pr-media` keeps on a PR (or issue): one per label (before,
 * after…), found by its marker and replaced on every run. Screenshots and
 * GIFs render inline from raw.githubusercontent.com (the repo is public);
 * Playwright's recordings are linked.
 */

import { prOfFolder, rawUrl, SCHEMES, stepTitle } from "./pr-media-files";
import type { MediaFlow } from "./pr-media-files";

export const PHONE_VIEWPORT = { width: 390, height: 844 } as const;

export function prMediaMarker(label: string): string {
  return `<!-- pr-media:${label} -->`;
}

type PrMediaCommentInput = {
  readonly label: string;
  readonly repo: string;
  // The `pr-media` commit holding the files.
  readonly mediaSha: string;
  // The commit the media was captured from.
  readonly sourceSha: string;
  readonly folder: string;
  readonly flows: ReadonlyArray<MediaFlow>;
  readonly gifsMissing: boolean;
};

const IMG_WIDTH = 200;

function image(url: string, alt: string): string {
  return `<img src="${url}" width="${IMG_WIDTH}" alt="${alt}">`;
}

function flowSection(input: PrMediaCommentInput, flow: MediaFlow): ReadonlyArray<string> {
  const url = (path: string) => rawUrl(input.repo, input.mediaSha, `${input.folder}/${path}`);

  const cell = (path: string | undefined, alt: string) =>
    path === undefined ? "—" : image(url(path), alt);

  const rows = flow.steps.map((step) => {
    const title = stepTitle(step.name);

    return `| ${title} | ${SCHEMES.map((scheme) => cell(step[scheme], `${title} (${scheme})`)).join(" | ")} |`;
  });

  const hasGif = SCHEMES.some((scheme) => flow.gif[scheme] !== undefined);
  const title = stepTitle(flow.name);

  const gifRow = hasGif
    ? [
        `| **Flow** | ${SCHEMES.map((scheme) => cell(flow.gif[scheme], `${title} flow (${scheme})`)).join(" | ")} |`,
      ]
    : [];

  const recordings = SCHEMES.flatMap((scheme) => {
    const path = flow.video[scheme];

    return path === undefined ? [] : [`[${scheme}](${url(path)})`];
  });

  return [
    `### ${title}`,
    "",
    "| Step | Light | Dark |",
    "| --- | --- | --- |",
    ...rows,
    ...gifRow,
    "",
    ...(recordings.length > 0 ? [`Recording (WebM): ${recordings.join(" · ")}`, ""] : []),
  ];
}

export function prMediaComment(input: PrMediaCommentInput): string {
  const pr = prOfFolder(input.folder.split("/")[0] ?? "");
  const prFlag = pr === undefined ? "" : ` --pr ${pr}`;

  return [
    prMediaMarker(input.label),
    `## PR media: ${input.label}`,
    "",
    `Phone (${PHONE_VIEWPORT.width}×${PHONE_VIEWPORT.height}, touch), light and dark, captured from ${input.sourceSha.slice(0, 7)}.`,
    "",
    ...(input.gifsMissing
      ? [
          "> [!NOTE]",
          "> No GIFs in this set: ffmpeg wasn't installed where it was captured. The recordings are linked instead.",
          "",
        ]
      : []),
    ...input.flows.flatMap((flow) => flowSection(input, flow)),
    `<sub>Rerun \`bun pr-media${prFlag} --label ${input.label}\` to replace this set. Files live on the \`pr-media\` branch under \`${input.folder}/\`; \`bun pr-media:delete${prFlag}\` removes them once this closes.</sub>`,
    "",
  ].join("\n");
}
