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
- [ ] Risk tier (`docs/agents/automerge.md`): low or medium → add `automerge` and say why; high → say which rule made it so
- [ ] UI change: PR media posted (`bun pr-media`, plus `--label before` from the base branch); see `apps/e2e/CLAUDE.md`
- [ ] Workspace `CLAUDE.md` / `CONTEXT.md` / ADR updated if conventions, domain terms or decisions changed
