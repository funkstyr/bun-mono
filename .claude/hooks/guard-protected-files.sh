#!/usr/bin/env bash
# PreToolUse hook: block hand edits to files that must be generated or kept secret.
#
#   .env / .env.*         secrets (templates like .env.example are allowed)
#   bun.lock              regenerate with `bun install`
#   */migrations/*.sql,   generate with `bun db:generate` from the drizzle schema
#   */migrations/meta/*
#
# Exit 2 blocks the tool call and shows stderr to Claude.

set -u

path=$(jq -r '.tool_input.file_path // .tool_input.notebook_path // empty')
[ -z "$path" ] && exit 0

name=$(basename "$path")

block() {
  echo "Blocked: $path is protected. $1" >&2
  exit 2
}

case "$name" in
  .env.example | .env.sample | .env.template) ;;
  .env | .env.*) block "It holds secrets; ask the user to change it." ;;
  bun.lock) block "Run \`bun install\` to regenerate it instead." ;;
esac

case "$path" in
  */migrations/*.sql | */migrations/meta/*) block "Edit the drizzle schema and run \`bun db:generate\` instead." ;;
esac

exit 0
