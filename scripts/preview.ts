#!/usr/bin/env bun
/**
 * `bun preview`: deploy the current branch as a Preview (ADR-0011): a
 * Cloudflare Workers Preview of the rooms-worker, then one of the static site
 * served from `/` and wired to it, and print their URLs. `bun preview:delete`
 * removes both. Running it again on the same branch updates the same Preview
 * (`scripts/preview-name.ts`).
 *
 * Needs `CLOUDFLARE_WORKERS_SUBDOMAIN` (the `<sub>` of `*.<sub>.workers.dev`)
 * and a Cloudflare login: `bunx wrangler login`, or `CLOUDFLARE_API_TOKEN`
 * plus `CLOUDFLARE_ACCOUNT_ID` as in CI, and the `royalty-games-preview` R2
 * bucket (`apps/rooms-worker/wrangler.jsonc`).
 */

import { z } from "zod";

import { previewUrls } from "./preview-name";

const STATIC_DIR = "apps/static";
const ROOMS_DIR = "apps/rooms-worker";

// Cloudflare's startup-CPU check is noisy near its limit: the same bundle can
// fail once and pass on the next try (as in deploy-rooms-worker.yml).
const STARTUP_CPU_ERROR = "code: 10021";
const DEPLOY_ATTEMPTS = 3;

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

// Runs a deploy, echoing its output, and retries only the startup-CPU error.
async function deployRetrying(cmd: ReadonlyArray<string>, cwd: string, attempt = 1): Promise<void> {
  const proc = Bun.spawn([...cmd], { cwd, stdout: "pipe", stderr: "pipe" });

  const [out, err] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
  ]);

  process.stdout.write(out);
  process.stderr.write(err);

  if ((await proc.exited) === 0) {
    return;
  }

  if (attempt >= DEPLOY_ATTEMPTS || !`${out}${err}`.includes(STARTUP_CPU_ERROR)) {
    throw new PreviewError(`\`${cmd.join(" ")}\` failed in ${cwd}`);
  }

  console.warn(`Startup CPU check failed (attempt ${attempt}); retrying.`);
  await Bun.sleep(10_000);

  return deployRetrying(cmd, cwd, attempt + 1);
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

function staticBuildEnv(roomHost: string): NodeJS.ProcessEnv {
  return { ...process.env, VITE_BASE_PATH: "/", VITE_ROOM_HOST: roomHost };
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
    await deletePreviews(urls.name);
    console.log(`Deleted Preview ${urls.name}.`);

    return;
  }

  // The rooms-worker bundles workspace packages from their dist/.
  await run(["bunx", "turbo", "run", "build", "--filter=rooms-worker^..."]);
  await deployRetrying(
    [
      "bun",
      "run",
      "preview:deploy",
      "--name",
      urls.name,
      "--var",
      `ALLOWED_ORIGINS:${urls.static}`,
    ],
    ROOMS_DIR,
  );

  await run(["bunx", "turbo", "run", "build", "--filter=static..."], {
    env: staticBuildEnv(urls.rooms),
  });
  await run(["bun", "run", "preview:deploy", "--name", urls.name], { cwd: STATIC_DIR });

  console.log(`\nPreview ${urls.name}:\n  site  ${urls.static}\n  rooms ${urls.rooms}`);
}

// Tries both, so a failure on one still removes the other.
async function deletePreviews(name: string) {
  const results = await Promise.allSettled(
    [STATIC_DIR, ROOMS_DIR].map((cwd) =>
      run(["bun", "run", "preview:delete", "--name", name], { cwd }),
    ),
  );

  const failed = results.filter((result) => result.status === "rejected");

  if (failed.length > 0) {
    throw new PreviewError(`Couldn't delete every part of Preview ${name}; see the output above.`);
  }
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
