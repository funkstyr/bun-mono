# Contributing

Thanks for your interest. This repo is worked on by both humans and AI coding agents (Claude Code), so the process below is the same for both.

## Setup

See [README.md → First-time setup](README.md#first-time-setup). In short: `bun install`, copy `apps/server/.env.example` to `apps/server/.env` (set a random `BETTER_AUTH_SECRET`), `bun db:init`, then `bun dev`. Every environment variable, including the `VITE_*` build vars and the Cloudflare ones for Previews, is listed in [README.md → Environment variables](README.md#environment-variables).

Before changing code, read the root [`CLAUDE.md`](CLAUDE.md) and the `CLAUDE.md` of each workspace you touch. They hold the conventions, commands, and gotchas. Domain vocabulary lives in [`CONTEXT-MAP.md`](CONTEXT-MAP.md) → per-context `CONTEXT.md`; architectural decisions live in [`docs/adr/`](docs/adr/).

## Workflow

1. **Start from an issue.** Work is tracked in GitHub Issues. Larger features begin as a PRD (`prd` label) that is split into slice issues linking back with `Parent: #N`.
2. **Triage labels** say who picks an issue up — see [`docs/agents/triage-labels.md`](docs/agents/triage-labels.md):
   - `needs-triage` → a maintainer still has to evaluate it
   - `needs-info` → waiting on the reporter
   - `ready-for-agent` → fully specified; an AFK agent can implement it
   - `ready-for-human` → needs a person
   - `wontfix` → will not be actioned
   - `agent-in-progress` → claimed; don't start it in parallel

   Slices list their dependencies under `## Blocked by`. Agents run the `work-issue` skill, which picks the next unblocked issue with `bun scripts/next-issue.ts`, claims it, and carries it through to a PR.

3. **Branch** off `main` (`feat/…`, `fix/…`, `chore/…`). Never push to `main` directly.
4. **Run the full gate** before opening a PR:

   ```bash
   bun check   # types → lint → format → knip → sherif → check:* → test → build → doctor → db:check
   ```

   CI runs the same checks ([ADR-0001](docs/adr/0001-ci-cd-quality-gates.md)), except React Doctor: in CI it is the advisory `react-doctor.yml` workflow, which comments on the PR but never fails it. `bun fix` applies the mechanical lint and format fixes.

   `git push` also runs a fast pre-push check (lefthook): type checks and tests (`check-types`, `test`, `test:bun`) for the packages changed since `origin/main` and the packages that depend on them, via `turbo --affected`. Turbo's cache keeps a one-package change to a few seconds. To skip it for one push, run `LEFTHOOK_EXCLUDE=affected git push`. `LEFTHOOK=0` skips every git hook.

5. **Open a PR** using the template. Link the issue with `Closes #N`. The `CI / check` job must be green before merge; PRs are squash-merged.

## Coverage

`bun run coverage` (also a CI step) runs vitest v8 coverage in every workspace with a `coverage` script and enforces two rules:

1. **Every package stays at or above 60%** on lines, branches, functions and statements. A package already below 60% on some metric is listed in [`coverage-baseline.json`](coverage-baseline.json) and may not drop below the numbers recorded there, so it can only climb. Packages at or above 60% aren't recorded, so an ordinary PR never edits the baseline file.
2. **Every source file your PR changes has at least 60% line coverage.** "Source file" means a non-test `src/**/*.{ts,tsx}` file in a workspace that reports coverage. 60% is meant to catch untested files, not to chase lines: if a file is tested, it usually clears it.

**Reading the PR comment.** CI posts one "Quality report" comment and edits it on every push, so it always reflects the latest commit (see [The PR quality report](#the-pr-quality-report)). Its Coverage badge reads ✅ or ❌, and the section still appears when the check fails. The table lists only the packages whose numbers changed against `main`, or that are below the floor or failing, with a ✅ / ❌ each; every package is in the collapsed "All packages" table. Each number has a band, 🟢 80% and up, 🟡 60–79%, 🔴 under 60%, and ▲ / ▼ with the change against `main`'s latest run. When your PR changes source files, a second table lists them with their line coverage and ✅ (at or above the floor), ❌ (below), or `exempt` with the reason. PRs from forks don't get the comment (their token is read-only); the same tables print in the CI log.

**Fixing a ❌ file.** Add tests for it. If it genuinely can't be unit-tested, exempt it: add an entry to `exempt` in [`coverage-policy.json`](coverage-policy.json) with a glob `pattern` (repo-relative, e.g. `apps/*/src/routes/**`) and a `reason`, in the same PR, so the reviewer sees why. Files with no executable code (types only) are exempt without an entry.

**The baseline file.** Only packages below 60% appear in it. When your change raises one of them, you may run `bun run coverage:update` and commit the result, so the new level is locked in; a package that climbs past 60% on every metric drops out of the file. The command floors values to two decimals, so the run that wrote them passes. If a below-floor package's drop is intended (deleting code along with its tests), use the same command and say why in the PR. Never record numbers for a package above 60%: v8 coverage moves slightly between runs and machines, and a precise baseline there fails unrelated PRs and makes every PR conflict on the file.

Run it locally the way CI does with `COVERAGE_REPORT=quality-report/coverage.json bun run coverage`, then `bun scripts/quality-report.ts` to print the comment; it diffs against `origin/main` (override with `COVERAGE_BASE`), so `git fetch` first.

## The PR quality report

CI posts one comment on each PR, titled "Quality report", and edits it in place on every push. It opens with one line, the overall result and the PR's risk tier, then one badge per section:

```
## Quality report · ✅ all passed · Risk: medium (UI, 452 non-test lines)
| Coverage ✅ | Lint ✅ | Bundle ✅ ±0 | e2e ✅ 113 |
```

Below that, each section appears only when it has something to say:

- **Coverage**, always: see [Coverage](#coverage).
- **Bundle**: one line with the gzipped JS of `apps/static` and `apps/web`'s client when no asset changed by 1 kB or more against the newest `main` run; otherwise a table of the assets that did, with ▲ / ▼. **Budget:** `check` fails when an app's gzipped JS grows by more than 10 kB. If the growth is intended (and can't load lazily), add the `bundle-ok` label and re-run the `check` job; the report then marks it ⚠️ accepted. Growth over 5% within the budget is a ⚠️ warning.
- **Lint warnings in changed files**: warnings (they don't fail `bun lint`, such as the 400-line file limit) in files your PR touches.
- **e2e**: one section for all the e2e groups (pages, rooms, web): tests that failed, and flaky ones that failed and then passed on a retry, each with the first line of its error and a link to the run.
- **Risk** (in the summary line): the tier [`docs/agents/automerge.md`](docs/agents/automerge.md) defines, from the files the PR changes and their line counts, with the reason. It fails nothing.

Each report step writes a JSON file into `quality-report/`, and `bun scripts/quality-report.ts` renders them into the comment, so you can preview it locally: `COVERAGE_REPORT=quality-report/coverage.json bun run coverage`, `BUNDLE_REPORT=quality-report/bundle.json bun scripts/bundle-report.ts` after `bun run build`, `LINT_REPORT=quality-report/lint.json bun scripts/lint-report.ts`, `RISK_REPORT=quality-report/risk.json bun scripts/risk-report.ts`, and `E2E_REPORT=quality-report/e2e.json bun scripts/e2e-report.ts` after a `CI=1 bun e2e`. In CI the rendering runs in a job without write access; a separate job that runs no PR code posts the result. PRs from forks don't get the comment; it prints in the `quality-render` job's log.

## Dependency advisories

CI runs `bun deps:audit` (`bun audit` at `--audit-level=high`) and fails on any high or critical advisory. To resolve one, upgrade: bump the version in the root `package.json` → `workspaces.catalog` and run `bun install`, or run `bun audit fix` for a transitive dependency. When no fixed version can be reached (say a dependency pins the vulnerable one), accept the advisory in [`audit-ignore.json`](audit-ignore.json) with its id and why it is safe:

```json
[
  {
    "id": "GHSA-xxxx-xxxx-xxxx",
    "reason": "Only reachable from the local dev server; drop once <dep> upgrades."
  }
]
```

An entry without a reason fails the check. Remove the entry once the fix lands.

## Commit messages

[Conventional Commits](https://www.conventionalcommits.org/): `type(scope)?: subject`, e.g. `feat(royalty): join the queue behind a full table`.

- **Types:** `feat`, `fix`, `chore`, `refactor`, `test`, `ci`, `docs`, `perf`, `build`, `revert`.
- **Scope** (optional): lowercase kebab-case, usually a workspace or domain area (`rooms`, `royalty`, `rooms-worker`).
- **Breaking change:** `!` before the colon (`refactor(royalty)!: …`).

PRs are squash-merged, so the PR title becomes the commit on `main`. The `PR title` workflow ([`scripts/check-pr-title.ts`](scripts/check-pr-title.ts)) fails any PR whose title doesn't match. Edit the title and the check re-runs.

A PR from a branch in this repo can get a **Preview** on request: the static site and its own guest Rooms, hosted on Cloudflare at `https://pr-<N>-projects-static.<subdomain>.workers.dev`. Add the `preview` label to deploy it; it redeploys on every push while the label is on, and taking the label off or closing the PR deletes it. To deploy a branch once without the label, run the **Preview** workflow from the Actions tab on that branch. The workflow (`.github/workflows/preview.yml`) keeps one PR comment with the links. PRs from forks can't get one. `bun preview` hosts your current branch the same way from your machine (ADR-0011).

## Code style

Follow the `house-style` skill in [`.claude/skills/house-style/`](.claude/skills/house-style/): duck/feature layout, file-size limits, strict TypeScript, fast tests. oxlint and oxfmt enforce the mechanical parts.

## Code of conduct

Participation is governed by the [Code of Conduct](CODE_OF_CONDUCT.md). Report security issues privately as described in [SECURITY.md](SECURITY.md).
