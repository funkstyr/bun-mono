# The `automerge` label

A PR labelled `automerge` squash-merges itself once `main`'s required checks (`check`, `e2e`) pass. The `Automerge` workflow (`.github/workflows/automerge.yml`) does it with GitHub's own auto-merge.

## Who applies it

**Only the maintainer.** Agents never add or remove `automerge`: merging is the human's call (see the `work-issue` skill). An agent may _suggest_ it in the PR body when a change is low risk, with a one-line reason, for example:

> Low risk, suggest `automerge`: tests and docs only, no runtime change.

Good candidates: tests, docs, CI-only changes, dependency patch bumps, small refactors with no behaviour change. Not: anything touching auth, the database schema or migrations, Room protocol limits, deploy config, or a UI change whose PR media you haven't looked at.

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
