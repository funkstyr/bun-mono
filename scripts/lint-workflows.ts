#!/usr/bin/env bun
/**
 * Lint the GitHub Actions workflows and the composite action under .github/:
 * actionlint (syntax, expressions, shellcheck on `run:` blocks) and zizmor
 * (security audit). Accepted findings live in .github/zizmor.yml, each with
 * its reason.
 *
 * Neither tool is an npm package, so neither is a dependency: CI installs
 * pinned, checksum-verified binaries (ci.yml's `workflow-lint` job). Locally,
 * a tool that isn't on PATH is skipped with a notice; under CI a missing tool
 * fails. Run via `bun lint:workflows`; exits 1 on any finding.
 */
import path from "node:path";

const ROOT = path.resolve(import.meta.dir, "..");

const TOOLS = [
  {
    name: "actionlint",
    // Finds .github/workflows from the repo root; reads .github/actionlint.yaml if present.
    args: [],
    install: "brew install actionlint, or https://github.com/rhysd/actionlint/releases",
  },
  {
    name: "zizmor",
    args: ["--config", ".github/zizmor.yml", ".github/workflows", ".github/actions"],
    install: "brew install zizmor, or https://github.com/zizmorcore/zizmor/releases",
  },
] as const;

type Tool = (typeof TOOLS)[number];

// Both run at once; each one's output is buffered and printed whole.
const lint = async (tool: Tool): Promise<boolean> => {
  const bin = Bun.which(tool.name);

  if (bin === null) {
    if (process.env.CI) {
      console.error(`${tool.name} isn't installed; CI must install it.`);

      return false;
    }

    console.warn(`Skipping ${tool.name}: not installed (${tool.install}). CI runs it.`);

    return true;
  }

  const proc = Bun.spawn([bin, ...tool.args], { cwd: ROOT, stdout: "pipe", stderr: "pipe" });

  const [out, err, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);

  console.log(`$ ${tool.name} ${tool.args.join(" ")}\n${out}${err}`);

  return code === 0;
};

const main = async (): Promise<void> => {
  const results = await Promise.all(TOOLS.map(lint));
  const failed = TOOLS.flatMap((tool, i) => (results[i] ? [] : [tool.name]));

  if (failed.length > 0) {
    console.error(`Workflow lint failed: ${failed.join(", ")}`);
    process.exit(1);
  }
};

if (import.meta.main) {
  await main();
}
