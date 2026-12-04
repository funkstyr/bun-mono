#!/usr/bin/env bun
/**
 * The one PR comment the Preview workflow keeps up to date (ADR-0011): where
 * a PR's Preview is, which commit it's built from, a failed deploy, or that
 * it was removed (label taken off, or PR closed). The workflow finds the comment by
 * `PREVIEW_COMMENT_MARKER` and edits it in place.
 *
 * CLI (the workflow): prints the body for `PREVIEW_STATUS` (deployed, failed,
 * removed), with `PR_NUMBER`, `CLOUDFLARE_WORKERS_SUBDOMAIN`, `HEAD_SHA`,
 * `RUN_URL` and the optional `ROOMS_DEPLOYMENT_URL` / `STATIC_DEPLOYMENT_URL`.
 */

import { previewUrls } from "./preview-name";

export const PREVIEW_COMMENT_MARKER = "<!-- preview-environment -->";

// Also in a removed Preview's comment, so the workflow can tell that closing
// the PR has nothing left to delete.
export const PREVIEW_REMOVED_MARKER = "<!-- preview-removed -->";

type PreviewUrls = ReturnType<typeof previewUrls>;

type PreviewCommentState =
  | {
      readonly status: "deployed";
      readonly sha: string;
      readonly urls: PreviewUrls;
      readonly deployments: { readonly rooms?: string; readonly static?: string };
    }
  | {
      readonly status: "failed";
      readonly sha: string;
      readonly urls: PreviewUrls;
      readonly runUrl: string;
    }
  | { readonly status: "removed"; readonly urls: PreviewUrls };

const shortSha = (sha: string) => sha.slice(0, 7);

const row = (label: string, url: string, deployment: string | undefined) =>
  `| ${label} | ${url} | ${deployment ?? "—"} |`;

export function previewComment(state: PreviewCommentState): string {
  const heading = `${PREVIEW_COMMENT_MARKER}\n## Preview \`${state.urls.name}\``;

  if (state.status === "removed") {
    return `${heading}\n${PREVIEW_REMOVED_MARKER}\n\nThis Preview (site, Rooms and Lobby) was removed. Add the \`preview\` label or run the Preview workflow on this branch to deploy it again.\n`;
  }

  if (state.status === "failed") {
    return [
      heading,
      "",
      `⚠️ The deploy for ${shortSha(state.sha)} failed ([run](${state.runUrl})). The links below may show an older commit, or nothing yet.`,
      "",
      `- Site: ${state.urls.static}`,
      `- Rooms: ${state.urls.rooms}`,
      "",
    ].join("\n");
  }

  return [
    heading,
    "",
    `Built from ${shortSha(state.sha)}. The site plays online on its own Rooms and Lobby, apart from production.`,
    "",
    "| | Preview (latest push) | This deploy |",
    "| --- | --- | --- |",
    row("Site", state.urls.static, state.deployments.static),
    row("Rooms", state.urls.rooms, state.deployments.rooms),
    "",
    "<sub>Pushes redeploy it while this PR has the `preview` label; otherwise run the Preview workflow again. Removed when the label comes off or the PR closes.</sub>",
    "",
  ].join("\n");
}

const STATUSES = ["deployed", "failed", "removed"] as const;

// The workflow's environment. No dependencies, so the comment job runs from a
// sparse checkout without `bun install`; `previewUrls` checks the PR number
// and subdomain.
function stateFromEnv(env: NodeJS.ProcessEnv): PreviewCommentState {
  const status = STATUSES.find((candidate) => candidate === env["PREVIEW_STATUS"]);

  if (status === undefined) {
    throw new Error(`PREVIEW_STATUS must be one of ${STATUSES.join(", ")}`);
  }

  const urls = previewUrls(
    { pr: Number(env["PR_NUMBER"]) },
    env["CLOUDFLARE_WORKERS_SUBDOMAIN"] ?? "",
  );

  const sha = env["HEAD_SHA"] ?? "";

  if (status === "removed") {
    return { status, urls };
  }

  if (status === "failed") {
    return { status, sha, urls, runUrl: env["RUN_URL"] ?? "" };
  }

  return {
    status,
    sha,
    urls,
    deployments: {
      rooms: env["ROOMS_DEPLOYMENT_URL"] || undefined,
      static: env["STATIC_DEPLOYMENT_URL"] || undefined,
    },
  };
}

if (import.meta.main) {
  process.stdout.write(previewComment(stateFromEnv(process.env)));
}
