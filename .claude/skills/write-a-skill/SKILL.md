---
name: write-a-skill
description: Create or edit agent skills with proper structure, progressive disclosure, and bundled resources. Use when user wants to create, write, build, or revise a skill.
---

# Writing Skills

A skill is a document an agent consumes. How to write one well (context pointers, the information hierarchy, completion criteria, leading words, pruning) is in [WRITING-FOR-AGENTS.md](WRITING-FOR-AGENTS.md); frontmatter and the model- vs user-invoked choice are in [SKILL-MECHANICS.md](SKILL-MECHANICS.md). Read both before drafting, and again when revising an existing skill.

## Process

1. **Gather requirements** - ask user about:
   - What task/domain does the skill cover?
   - What specific use cases should it handle (its **branches**)?
   - Does the agent need to reach it on its own, or only when the user types its name?
   - Does it need executable scripts or just instructions?
   - Any reference materials to include?

2. **Draft the skill** in `.claude/skills/<name>/`:
   - SKILL.md with concise instructions, each step ending on a clear completion criterion
   - Reference files for what only some branches need
   - Utility scripts if deterministic operations are needed (TypeScript run with `bun`)

3. **Wire it in.** Add a row to the "Which skill for which step" table in the root `CLAUDE.md` when the skill owns a step of the workflow. A skill copied from an upstream repo also gets an entry in `skills-vendored.json` (or `skills-lock.json` when the `skills` CLI installed it).

4. **Review with user** - present draft and ask:
   - Does this cover your use cases?
   - Anything missing or unclear?
   - Should any section be more/less detailed?

## Skill Structure

```
skill-name/
├── SKILL.md           # Main instructions (required)
├── REFERENCE.md       # Detailed docs (if needed)
├── EXAMPLES.md        # Usage examples (if needed)
└── scripts/           # Utility scripts (if needed)
    └── helper.ts
```

## Description Requirements

The description is the skill's always-loaded **context pointer**: the only thing the agent sees when deciding which skill to load, and it costs context on every turn. Give the agent just enough to know:

1. What capability this skill provides
2. When to trigger it: one trigger per distinct branch (keywords, contexts, file types), not synonyms of one branch

**Format**: max 1024 chars, third person, first sentence says what it does, second sentence "Use when [specific triggers]". A user-invoked skill (`disable-model-invocation: true`) gets a one-line human-facing summary instead.

**Good**: `Extract text and tables from PDF files, fill forms, merge documents. Use when working with PDF files or when user mentions PDFs, forms, or document extraction.`

**Bad**: `Helps with documents.` (no way to tell it from other document skills)

## When to Add Scripts

Add utility scripts when the operation is deterministic (validation, formatting), the same code would be generated repeatedly, or errors need explicit handling. Scripts save tokens and improve reliability vs generated code.

## Review Checklist

After drafting, verify:

- [ ] Description includes triggers ("Use when..."), one per branch
- [ ] SKILL.md under 100 lines; branch-only material disclosed behind a pointer
- [ ] Every step has a checkable completion criterion
- [ ] No restating what `package.json`, config or `--help` already say
- [ ] No no-ops: every sentence changes behaviour versus the default
- [ ] Prohibitions paired with the positive target behaviour
- [ ] Consistent terminology; references one level deep
