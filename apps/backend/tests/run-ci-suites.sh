#!/usr/bin/env bash
# W2 helper: run repo CI suites (scripts/ci/*) from a worker worktree.
# cleanCheckout() requires node 22 and no dotenv files in root/apps/web/apps/workers,
# so we temporarily move the root .env aside and restore it on exit.
# Toolchain: ~/.cache/stockdepth-ci-tools/{node22,py311}/bin (prepared per supervisor note).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
TOOLS="$HOME/.cache/stockdepth-ci-tools"
HOLD="/tmp/opencode/w2-root.env.hold"
SUITE="${1:?usage: run-ci-suites.sh <security|integration|all>}"

if [ -f "$ROOT/.env" ]; then mv "$ROOT/.env" "$HOLD"; fi
restore() { [ -f "$HOLD" ] && mv "$HOLD" "$ROOT/.env" || true; }
trap restore EXIT

export PATH="$TOOLS/node22/bin:$TOOLS/py311/bin:$PATH"
case "$SUITE" in
  security)
    "$TOOLS/node22/bin/node" "$ROOT/scripts/ci/test-security.cjs"
    ;;
  integration)
    export CI_POSTGRES_URL="${CI_POSTGRES_URL:-postgres://stockdepth_ci:ci-disposable-password@127.0.0.1:25432/stockdepth_ci_admin}"
    "$TOOLS/node22/bin/node" "$ROOT/scripts/ci/test-integration.cjs"
    ;;
  all)
    "$TOOLS/node22/bin/node" "$ROOT/scripts/ci/test-security.cjs"
    export CI_POSTGRES_URL="${CI_POSTGRES_URL:-postgres://stockdepth_ci:ci-disposable-password@127.0.0.1:25432/stockdepth_ci_admin}"
    "$TOOLS/node22/bin/node" "$ROOT/scripts/ci/test-integration.cjs"
    ;;
  *) echo "unknown suite: $SUITE" >&2; exit 2 ;;
esac