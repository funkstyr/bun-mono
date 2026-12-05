# Issue tracker: GitHub (with local `.scratch/backup/` mirror)

Issues and PRDs for this repo live as GitHub issues. The `gh` CLI is the primary interface. A local mirror at `.scratch/backup/` exists for disaster recovery and offline reference; it is gitignored.

## Conventions

- **Create an issue**: `gh issue create --title "..." --body "..."`. Use a heredoc for multi-line bodies. Capture the issue number from the URL `gh` prints.
- **Read an issue**: `gh issue view <number> --comments`.
- **List issues**: `gh issue list --state open --json number,title,body,labels,comments --jq '[.[] | {number, title, body, labels: [.labels[].name], comments: [.comments[].body]}]'` with appropriate `--label` and `--state` filters.
- **Comment on an issue**: `gh issue comment <number> --body "..."`.
- **Apply / remove labels**: `gh issue edit <number> --add-label "..."` / `--remove-label "..."`.
- **Close**: `gh issue close <number> --comment "..."`.

The `prd` label distinguishes parent product-requirements issues from their child slice issues. Slice issues reference their PRD with `Parent: #<prd-number>` in the body, and are also linked as native GitHub sub-issues of the PRD (`--parent <prd-number>`), so the PRD shows slice progress.

## Sprints — milestones on the `Issues` board

A **sprint** is a small group of related PRDs worked together, not a fixed time box. Each sprint is a repo milestone: its title names the theme, its description states the goal and lists its PRDs, and a target date is optional. A PRD and all of its slices share the PRD's milestone. Bugs and one-off issues may stay outside any sprint.

Every PRD and slice also goes on the user project **`Issues`** (https://github.com/users/funkstyr/projects/2), the overview of all work. (Project 1, `bun-mono`, is legacy.)

Its **Status** columns are Backlog → Ready → In progress → In review → Done. `bun issue:status <N> <backlog|ready|in-progress|in-review|done>` moves a card (adding the issue to the board if needed). A new `ready-for-agent` issue goes to Ready; the `work-issue` skill moves it to In progress at the claim and to In review once the PR is open, and the board's own workflow moves it to Done when the issue closes. If `--project Issues` on `gh issue create` can't find the board, create the issue without it and run `bun issue:status <N> ready` (or `backlog`).

- **List sprints**: `gh api repos/{owner}/{repo}/milestones --jq '.[] | "\(.number) \(.title) (\(.open_issues) open / \(.closed_issues) closed)"'`.
- **Start a sprint**: `gh api repos/{owner}/{repo}/milestones -f title="<theme>" -f description="<goal>. PRDs: #N, #M."`. Add a PRD to an existing sprint when it shares the theme; start a new one otherwise, and ask the user if it's unclear.
- **Create a PRD**: `gh issue create --label prd --label ready-for-agent --milestone "<sprint>" --project Issues --title "..." --body-file -`.
- **Create a slice**: `gh issue create --parent <prd-number> --milestone "<sprint>" --project Issues --label ready-for-agent --title "..." --body-file -`.
- **Move an issue**: `gh issue edit <number> --milestone "<sprint>"` (and `--parent <prd-number>` for a slice created without it).
- **Close a sprint**: once all its issues are closed, `gh api -X PATCH repos/{owner}/{repo}/milestones/<number> -f state=closed`.

Infer the repo from `git remote -v` — `gh` does this automatically inside a clone.

## Local mirror — `.scratch/backup/`

Every GitHub issue is mirrored to `.scratch/backup/<NNN>-<slug>.md`, with a YAML frontmatter block containing `number`, `state`, `labels`, `milestone` (when set), and timestamps, followed by the title and body.

Two paths keep the mirror current:

1. **Dual-write on creation.** When a skill creates a new GitHub issue, it should run `bun run scratch:sync` immediately after, or invoke the importer directly, so the new issue lands in `.scratch/backup/` right away. Don't try to hand-author the backup file — `bun run scratch:sync` is the only writer.
2. **Pre-push sync.** `lefthook.yml` runs `bun run scratch:sync` on `pre-push`, so any GitHub-side changes (new comments, label edits, closes) land in the mirror before code leaves the laptop.

The sync script (`scripts/sync-scratch.ts`):

- Lists every issue (`--state all`) via `gh`.
- Writes one file per issue to `.scratch/backup/`, padded with the GitHub issue number for stable sort order.
- Deletes any `.scratch/backup/*.md` whose number no longer exists on GitHub.
- Does not touch the legacy feature-grouped directories (`.scratch/chat/`, `.scratch/royalty/`, etc.) — those are the pre-migration snapshot and stay untouched as a historical artifact.

## When a skill says "publish to the issue tracker"

Create a GitHub issue with `gh issue create`. Then run `bun run scratch:sync` so the new issue lands in `.scratch/backup/`.

## When a skill says "fetch the relevant ticket"

Run `gh issue view <number> --comments`. If GitHub is unreachable, fall back to `.scratch/backup/<NNN>-*.md`.
