#!/usr/bin/env bash
set -euo pipefail

# Install the dependencies of the self-contained Harness Pro plugin. The Codex/
# Grok adapter and microphone/cleanup pipeline live under integrations/ so a
# clone of the launcher repository needs no sibling checkouts.
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"

for dependency in deepseek-codex-grok-cli-integration deepseek-microphone-cleanup-integration; do
  if [[ ! -f "${root}/integrations/${dependency}/package.json" ]]; then
    printf 'Missing vendored integration: %s\n' "${root}/integrations/${dependency}" >&2
    exit 1
  fi
done

npm install --prefix "$root" --ignore-scripts --no-audit --no-fund
printf 'Harness Pro dependencies installed (including bundled integrations).\n'
