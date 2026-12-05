#!/usr/bin/env bun
/**
 * Run `ark check` (ADR 0013) in each app that precompiles arktype with
 * `@ark/aot`: it lists every definition the build would refuse, with its fix,
 * where a build stops at the first one. It follows each app's imports into
 * the packages' compiled dist/, as the build does, so build the packages
 * first (`bun build:packages`; `bun check` and CI build before this).
 *
 * Prints what isn't accepted and each app's summary line. Run by `bun check`
 * and CI via `bun check:ark`; exits 1 if any app has a refusal.
 */
import path from "node:path";

const ROOT = path.resolve(import.meta.dir, "..");

const APPS = ["web", "static", "rooms-worker"] as const;

// The `ark` bin comes with arktype, which apps/static doesn't depend on, so
// every run starts from an app that has it and points --cwd at the others.
const BIN_DIR = path.join(ROOT, "apps/rooms-worker");

const checkApp = async (app: string): Promise<boolean> => {
  const proc = Bun.spawn(["bun", "x", "ark", "check", "--cwd", `../${app}`, "src"], {
    cwd: BIN_DIR,
    stdout: "pipe",
    stderr: "inherit",
  });

  const out = await new Response(proc.stdout).text();
  const code = await proc.exited;

  const shown = out.split("\n").filter((line) => line !== "" && !line.endsWith(" accepted"));

  console.log(`apps/${app}: ${shown.join("\n")}`);

  return code === 0;
};

const main = async (): Promise<void> => {
  const results = await Promise.all(APPS.map(checkApp));

  if (results.includes(false)) {
    process.exit(1);
  }
};

if (import.meta.main) {
  await main();
}
