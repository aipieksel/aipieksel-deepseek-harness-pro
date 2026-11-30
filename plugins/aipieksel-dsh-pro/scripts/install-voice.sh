#!/usr/bin/env bash
set -euo pipefail

# Compatibility entrypoint. The full idempotent runtime check now lives in
# bootstrap.sh, which also handles the repo data defaults and model reuse.
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
exec "$root/scripts/bootstrap.sh" "$@"
