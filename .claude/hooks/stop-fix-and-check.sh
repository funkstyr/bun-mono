#!/usr/bin/env bash
# Stop hook: full monorepo quality gate at the end of every turn.
#
# 1. `bun fix`        — apply mechanical fixes (oxlint --fix + oxfmt --write).
# 2. `bun lint`       — oxlint, including the vendored anti-slop plugins.
# 3. `bun format`     — oxfmt --check.
# 4. `bun check-types`— tsc across all packages (turbo-cached).
# 5. `bun run test`   — vitest + server bun integration tests (turbo-cached).
# 6. `bun doctor`     — react-doctor; warnings block too.
# 7. `bun knip`       — unused files, exports, and dependencies.
# 8. `bun sherif`     — package.json hygiene (catalog drift, misplaced deps).
#
# Every check runs even if an earlier one fails, so one turn surfaces every
# problem. On any failure the output goes to stderr and the hook exits 2,
# which blocks Stop and hands the errors back to Claude to fix.
#
# Turns that change nothing (questions, reviews) are skipped: after a green
# run the hook stores a fingerprint of HEAD + the working tree, and exits
# early while that fingerprint still matches.

set -u

cd "${CLAUDE_PROJECT_DIR:-$(pwd)}" || exit 0

stamp_file="$(git rev-parse --git-path claude-quality-stamp 2>/dev/null)" || stamp_file=""

fingerprint() {
  {
    git rev-parse HEAD
    git status --porcelain=v1 --untracked-files=all
    git diff HEAD
    git ls-files --others --exclude-standard -z | xargs -0 shasum 2>/dev/null
  } | shasum | cut -d' ' -f1
}

if [ -n "$stamp_file" ] && [ -f "$stamp_file" ] && [ "$(cat "$stamp_file")" = "$(fingerprint)" ]; then
  exit 0
fi

bun fix >/dev/null 2>&1

failed=0
report=""

run_check() {
  local name=$1 lines=$2
  shift 2
  local out
  if ! out=$("$@" 2>&1); then
    failed=1
    report+=$'\n'"=== ${name} failed ==="$'\n'"$(echo "$out" | tail -"$lines")"$'\n'
  fi
}

run_check "bun lint (oxlint + anti-slop)" 60 bun lint
run_check "bun format (oxfmt --check)" 30 bun format
run_check "bun check-types" 60 bun check-types
run_check "bun run test" 80 bun run test
run_check "bun doctor (react-doctor)" 60 bun doctor
run_check "bun knip (unused code + deps)" 60 bun run knip
run_check "bun sherif (package.json hygiene)" 40 bun run sherif

if [ $failed -ne 0 ]; then
  echo "Quality gate failed — fix these before finishing:$report" >&2
  [ -n "$stamp_file" ] && rm -f "$stamp_file"
  exit 2
fi

[ -n "$stamp_file" ] && fingerprint >"$stamp_file"
exit 0
