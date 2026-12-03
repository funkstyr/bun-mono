# AGENTS.md

Instructions for AI coding agents (Codex, Copilot, Cursor, Claude Code, and others).

This repo keeps its agent instructions in `CLAUDE.md` files. **Read [`CLAUDE.md`](CLAUDE.md) at the root first**, then the `CLAUDE.md` inside every `apps/*` or `packages/*` workspace you touch. They are the source of truth; this file only points to them.

Essentials:

- Runtime and package manager: **Bun** (`bun install`, `bun --filter <name> <script>`).
- Done means `bun check` passes (check-types → lint → format → knip → sherif → check:exports → check:claude-md → test → build → doctor → db:check). CI runs the same checks, except React Doctor, which is an advisory workflow there.
- Domain vocabulary: [`CONTEXT-MAP.md`](CONTEXT-MAP.md) → per-context `CONTEXT.md`. Decisions: [`docs/adr/`](docs/adr/).
- Issues: GitHub Issues via `gh`; pick up issues labelled `ready-for-agent`. See [`docs/agents/`](docs/agents/).
- Process: [`CONTRIBUTING.md`](CONTRIBUTING.md).
