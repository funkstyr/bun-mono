# Contributing

Thanks for your interest. This repo is worked on by both humans and AI coding agents (Claude Code), so the process below is the same for both.

## Setup

See [README.md → First-time setup](README.md#first-time-setup). In short: `bun install`, copy `apps/server/.env.example` to `apps/server/.env`, then `bun dev`.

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
   bun check   # check-types → lint → format → test → build → doctor
   ```

   This is the same command CI runs ([ADR-0001](docs/adr/0001-ci-cd-quality-gates.md)). `bun fix` applies the mechanical lint and format fixes.

   `git push` also runs a fast pre-push check (lefthook): type checks and tests (`check-types`, `test`, `test:bun`) for the packages changed since `origin/main` and the packages that depend on them, via `turbo --affected`. Turbo's cache keeps a one-package change to a few seconds. To skip it for one push, run `LEFTHOOK_EXCLUDE=affected git push`. `LEFTHOOK=0` skips every git hook.

5. **Open a PR** using the template. Link the issue with `Closes #N`. The `CI / check` job must be green before merge; PRs are squash-merged.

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

## Code style

Follow the `house-style` skill in [`.claude/skills/house-style/`](.claude/skills/house-style/): duck/feature layout, file-size limits, strict TypeScript, fast tests. oxlint and oxfmt enforce the mechanical parts.

## Code of conduct

Participation is governed by the [Code of Conduct](CODE_OF_CONDUCT.md). Report security issues privately as described in [SECURITY.md](SECURITY.md).
