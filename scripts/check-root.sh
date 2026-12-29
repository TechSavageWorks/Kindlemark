#!/usr/bin/env bash
# Tracked-root allowlist (docs/REPOSITORY_STANDARDS.md section 3).
# Usage: scripts/check-root.sh [dir]           check dir (default: repo root)
#        scripts/check-root.sh --self-test      prove the check fails on an extra root file
# index.html is the game's page: a browser opens it to play, and the Windows app reads its markup.
# Works from a source archive without .git: it lists the directory itself.
set -euo pipefail

ALLOWED=(
  README.md AGENTS.md CLAUDE.md DEVELOPMENT_HANDOFF.md LICENSE
  .gitignore .gitattributes .github
  index.html
  assets docs native paper scripts src tests tools
)

check() {
  local dir=$1 bad=0 name ok a
  for path in "$dir"/* "$dir"/.[!.]*; do
    [ -e "$path" ] || continue
    name=$(basename "$path")
    [ "$name" = ".git" ] || [ "$name" = "dist" ] && continue
    ok=0
    for a in "${ALLOWED[@]}"; do [ "$name" = "$a" ] && ok=1 && break; done
    if [ $ok = 0 ]; then echo "Not allowed in the repository root: $name"; bad=1; fi
  done
  return $bad
}

if [ "${1:-}" = "--self-test" ]; then
  tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
  for a in "${ALLOWED[@]}"; do case "$a" in *.*) : > "$tmp/$a" ;; *) mkdir "$tmp/$a" ;; esac; done
  check "$tmp" >/dev/null || { echo "FAIL: a clean copy of the allowed names was rejected"; exit 1; }
  touch "$tmp/stray-notes.txt"
  if check "$tmp" >/dev/null; then echo "FAIL: the check accepted stray-notes.txt in the root"; exit 1; fi
  echo "Root check self-test passed (allowed names accepted, stray file rejected)."
  exit 0
fi

dir=${1:-$(cd "$(dirname "$0")/.." && pwd)}
check "$dir" && echo "Root check passed."
