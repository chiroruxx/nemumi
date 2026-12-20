#!/usr/bin/env bash
set -euo pipefail

# Read every NUL-delimited path, including both sides of renames.
scope=lint
while IFS= read -r -d '' path; do
  case "$path" in
    scripts/*|tests/*|.codex/hooks/*|.codex/hooks.json|.claude/hooks/*|.claude/settings.json)
      if [[ $scope == lint ]]; then scope=test; fi ;;
    .agents/*|.claude/*|.codex/*|docs/*|AGENTS.md|README.md) ;;
    *) scope=full ;;
  esac
done
echo "scope=$scope"
