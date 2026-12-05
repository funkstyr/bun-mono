## What

<!-- One or two sentences on the change. -->

Closes #

## Why

<!-- The problem this solves, or the issue/PRD context. -->

## How to verify

<!-- Commands or steps a reviewer can run. -->

## Checklist

- [ ] `bun check` passes locally (check-types → lint → format → test → build → doctor)
- [ ] Tests added or updated for new behaviour
- [ ] Low risk? If it meets the bar in `docs/agents/automerge.md`, add `automerge` and say why; otherwise say which rule ruled it out
- [ ] UI change: PR media posted (`bun pr-media`, plus `--label before` from the base branch); see `apps/e2e/CLAUDE.md`
- [ ] Workspace `CLAUDE.md` / `CONTEXT.md` / ADR updated if conventions, domain terms or decisions changed
