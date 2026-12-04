#!/usr/bin/env bun
/**
 * `bun preview`: deploy the current branch as a Preview, a Cloudflare
 * Workers Preview of the static site served from `/` (ADR-0011), and print
 * its URL. `bun preview:delete` removes it. Running it again on the same
 * branch updates the same Preview (`scripts/preview-name.ts`).
 *
 * Needs `CLOUDFLARE_WORKERS_SUBDOMAIN` (the `<sub>` of `*.<sub>.workers.dev`)
 * and a Cloudflare login: `bunx wrangler login`, or `CLOUDFLARE_API_TOKEN`
 * plus `CLOUDFLARE_ACCOUNT_ID` as in CI. Online play is off in the Preview
 * for now: the site is built without `VITE_ROOM_HOST`.
 */

import { z } from "zod";

import { previewUrls } from "./preview-name";

const STATIC_DIR = "apps/static";

class PreviewError extends Error {}

async function run(
  cmd: ReadonlyArray<string>,
  options: { cwd?: string; env?: NodeJS.ProcessEnv } = {},
) {
  const proc = Bun.spawn([...cmd], { ...options, stdout: "inherit", stderr: "inherit" });

  if ((await proc.exited) !== 0) {
    throw new PreviewError(`\`${cmd.join(" ")}\` failed`);
  }
}

async function output(cmd: ReadonlyArray<string>, cwd?: string): Promise<string> {
  const proc = Bun.spawn([...cmd], { cwd, stdout: "pipe", stderr: "pipe" });
  const text = await new Response(proc.stdout).text();

  return (await proc.exited) === 0 ? text.trim() : "";
}

async function currentBranch(): Promise<string> {
  const branch = await output(["git", "rev-parse", "--abbrev-ref", "HEAD"]);

  if (branch === "" || branch === "HEAD") {
    throw new PreviewError(
      "Check out a branch first: a Preview is named after the current branch.",
    );
  }

  return branch;
}

async function requireCloudflareLogin() {
  if (process.env.CLOUDFLARE_API_TOKEN) {
    return;
  }

  const whoami = await output(["bunx", "wrangler", "whoami", "--json"], STATIC_DIR);

  if (!isLoggedIn(whoami)) {
    throw new PreviewError(
      "Not logged in to Cloudflare: run `bunx wrangler login`, or set CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID.",
    );
  }
}

// `wrangler whoami --json`; anything else (not JSON, a failed run) is "no".
const whoamiSchema = z.object({ loggedIn: z.boolean() });

function isLoggedIn(whoamiJson: string): boolean {
  try {
    return whoamiSchema.parse(JSON.parse(whoamiJson)).loggedIn;
  } catch {
    return false;
  }
}

function staticBuildEnv(): NodeJS.ProcessEnv {
  const { VITE_ROOM_HOST: _roomHost, ...env } = process.env;

  return { ...env, VITE_BASE_PATH: "/" };
}

function previewNamed(branch: string, subdomain: string) {
  try {
    return previewUrls({ branch }, subdomain);
  } catch (error) {
    throw new PreviewError(error instanceof Error ? error.message : String(error));
  }
}

async function main() {
  const remove = process.argv.includes("delete");
  const subdomain = process.env.CLOUDFLARE_WORKERS_SUBDOMAIN;

  if (!subdomain) {
    throw new PreviewError(
      "Set CLOUDFLARE_WORKERS_SUBDOMAIN to your account's workers.dev subdomain (the <sub> in <worker>.<sub>.workers.dev).",
    );
  }

  const urls = previewNamed(await currentBranch(), subdomain);

  await requireCloudflareLogin();

  if (remove) {
    await run(["bun", "run", "preview:delete", "--name", urls.name], {
      cwd: STATIC_DIR,
    });
    console.log(`Deleted Preview ${urls.name}.`);

    return;
  }

  await run(["bunx", "turbo", "run", "build", "--filter=static..."], { env: staticBuildEnv() });
  await run(["bun", "run", "preview:deploy", "--name", urls.name], { cwd: STATIC_DIR });
  console.log(`\nPreview ${urls.name}: ${urls.static}`);
}

try {
  await main();
} catch (error) {
  if (!(error instanceof PreviewError)) {
    throw error;
  }

  console.error(error.message);
  process.exit(1);
}
