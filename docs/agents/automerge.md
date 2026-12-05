# The `automerge` label

A PR labelled `automerge` squash-merges itself once `main`'s required checks (`check`, `e2e`) pass. The `Automerge` workflow (`.github/workflows/automerge.yml`) does it with GitHub's own auto-merge.

## Who applies it

**The maintainer, or the coding agent when the PR meets the low-risk bar below.** The agent decides when it opens the PR (`work-issue`), adds the label with `gh pr edit <n> --add-label automerge`, and says why in the PR body:

> **Low risk → `automerge`:** tests and docs only, no runtime change.

When a PR doesn't qualify, the agent leaves the label off and says which rule ruled it out, so the maintainer can still add it. The maintainer can remove the label at any time before the merge.

### The low-risk bar

A PR qualifies only if **every** one of these holds:

1. `bun check` and the merge-ready gate passed locally, with no must-fix review findings.
2. It is not stacked (its base is `main`).
3. It changes **none** of:
   - authentication or sessions (`packages/auth`, the api's account and session routers, `apps/web`'s auth middleware)
   - the database schema or migrations (`packages/db`)
   - the Room protocol, its limits or feature flags (`packages/room-protocol`), or how a Room or Durable Object stores state (`room-server`, `rooms-worker` storage)
   - deploy and hosting config (`wrangler.*`, `Dockerfile`s, `docker-compose.yml`, `.github/workflows/`), secrets or env schemas (`packages/env`)
   - security-sensitive code (CORS, origin checks, rate limits, input validation at a trust boundary)
   - dependency versions beyond a patch bump
4. It is **one** of:
   - tests, test helpers or e2e specs only
   - docs, `CLAUDE.md`, `CONTEXT.md`, ADRs, skills or comments only
   - tooling scripts outside the shipped apps (`scripts/`, lint and format config) that `bun check` exercises
   - a refactor with no behaviour change, covered by existing tests, under about 300 changed lines
   - a bug fix under about 100 changed lines with a regression test, outside the areas in rule 3

**UI changes don't qualify** (they need a human look at the PR media), and neither does anything an issue marks as needing a decision (`ready-for-human`). When in doubt, leave it off.

## How it behaves

- **Label added:** auto-merge turns on (squash). The PR merges as soon as the checks are green; the branch is deleted (repo setting).
- **Label removed:** auto-merge turns off.
- **Main moves ahead:** `main` requires branches to be up to date, so on every push to `main` the workflow updates each open labelled PR that is behind, which re-runs its checks. If the update conflicts, the PR stays open with a warning in the workflow run; rebase it by hand.
- **Stacked PRs** (base isn't `main`) are skipped with a warning. Label one once its blocker merges and it targets `main`.
- A failing check leaves the PR open with auto-merge still on: push a fix and it merges when green.

## Setup (once)

The workflow needs a repo secret **`AUTOMERGE_TOKEN`**: a fine-grained personal access token limited to this repository with **Contents: read and write** and **Pull requests: read and write**. A merge or branch update made with the built-in `GITHUB_TOKEN` triggers no other workflows, so `main` wouldn't deploy and updated PRs wouldn't re-run CI.

```sh
gh secret set AUTOMERGE_TOKEN   # paste the token when asked
```

Repo setting "Allow auto-merge" must be on (it is). Without the secret, labelling fails the workflow with a message pointing here.
