#!/usr/bin/env bash
# Local PostgreSQL 16 for CI integration tests (CONTRACTS §4, main be81a50).
#
# Idempotent facility manager: `start` skips when a healthy cluster is already
# listening; safe to run from any worktree. Provides start/stop/status/restart.
#
# Facility contract (broadcast by supervisor, 2026-12-31):
#   host/port : 127.0.0.1:25432          (override: SD_CI_PG_PORT)
#   role      : stockdepth_ci (superuser, local-only disposable)
#   password  : ci-disposable-password   (matches the repo CI container)
#   database  : stockdepth_ci_admin
#   CI_POSTGRES_URL=postgres://stockdepth_ci:ci-disposable-password@127.0.0.1:25432/stockdepth_ci_admin
#
# Runtime: conda env `sdpg16` (postgresql=16 from conda-forge). If missing:
#   conda create -y -n sdpg16 --override-channels -c conda-forge postgresql=16
#
# Data/log/socket location: ~/.cache/stockdepth-ci-tools/ (override: SD_CI_PG_BASE).
# Docs: docs/refactor/notes/w4-ci-pg.md
set -euo pipefail

PORT="${SD_CI_PG_PORT:-25432}"
BASE_DIR="${SD_CI_PG_BASE:-$HOME/.cache/stockdepth-ci-tools}"
PGDATA="${SD_CI_PGDATA:-$BASE_DIR/pgdata}"
LOGFILE="$BASE_DIR/pg.log"
CI_USER="${SD_CI_PG_USER:-stockdepth_ci}"
CI_PASSWORD="${SD_CI_PG_PASSWORD:-ci-disposable-password}"
CI_DB="${SD_CI_PG_DB:-stockdepth_ci_admin}"

# Locate the sdpg16 conda environment binaries.
PGBIN="${SD_CI_PGBIN:-}"
if [ -z "$PGBIN" ]; then
  for candidate in "$HOME/miniconda3/envs/sdpg16/bin" \
                   "${CONDA_PREFIX:-}/envs/sdpg16/bin" \
                   "$HOME/anaconda3/envs/sdpg16/bin" \
                   "$HOME/miniforge3/envs/sdpg16/bin"; do
    if [ -n "$candidate" ] && [ -x "$candidate/pg_ctl" ]; then PGBIN="$candidate"; break; fi
  done
fi
if [ -z "$PGBIN" ] || [ ! -x "$PGBIN/pg_ctl" ]; then
  echo "pg16-local: sdpg16 conda env not found. Create it with:" >&2
  echo "  conda create -y -n sdpg16 --override-channels -c conda-forge postgresql=16" >&2
  exit 1
fi

pg_url() { echo "postgres://${CI_USER}:${CI_PASSWORD}@127.0.0.1:${PORT}/${CI_DB}"; }

# Healthy = TCP accepting connections AND the expected role/database/auth works.
health() {
  "$PGBIN/pg_isready" -h 127.0.0.1 -p "$PORT" -q 2>/dev/null &&
  PGPASSWORD="$CI_PASSWORD" "$PGBIN/psql" -h 127.0.0.1 -p "$PORT" -U "$CI_USER" -d "$CI_DB" \
    -tAc 'SELECT 1' >/dev/null 2>&1
}

socket_psql() {
  "$PGBIN/psql" -h "$BASE_DIR" -p "$PORT" -U "$CI_USER" -d postgres -v ON_ERROR_STOP=1 "$@"
}

cmd_start() {
  if health; then
    echo "pg16-local: already running and healthy on 127.0.0.1:${PORT} — nothing to do."
    echo "CI_POSTGRES_URL=$(pg_url)"
    return 0
  fi
  mkdir -p "$BASE_DIR"
  if [ ! -s "$PGDATA/PG_VERSION" ]; then
    echo "pg16-local: initializing cluster at $PGDATA ..."
    "$PGBIN/initdb" -D "$PGDATA" -U "$CI_USER" --auth-local=trust --auth-host=scram-sha-256 -E UTF8 >>"$LOGFILE" 2>&1
  fi
  if ! health; then
    echo "pg16-local: starting server on 127.0.0.1:${PORT} (log: $LOGFILE) ..."
    "$PGBIN/pg_ctl" -D "$PGDATA" -l "$LOGFILE" \
      -o "-p ${PORT} -c listen_addresses=127.0.0.1 -k ${BASE_DIR}" -w start
  fi
  # Idempotent provisioning: role password + database (local socket is trust).
  socket_psql -c "ALTER USER \"${CI_USER}\" WITH PASSWORD '${CI_PASSWORD}';" >/dev/null
  if ! socket_psql -tAc "SELECT 1 FROM pg_database WHERE datname='${CI_DB}'" | grep -q 1; then
    socket_psql -c "CREATE DATABASE \"${CI_DB}\";" >/dev/null
  fi
  if health; then
    echo "pg16-local: READY."
    echo "CI_POSTGRES_URL=$(pg_url)"
  else
    echo "pg16-local: started but health check failed; inspect $LOGFILE" >&2
    exit 1
  fi
}

cmd_stop() {
  if "$PGBIN/pg_ctl" -D "$PGDATA" status >/dev/null 2>&1; then
    "$PGBIN/pg_ctl" -D "$PGDATA" stop -m fast
  else
    echo "pg16-local: not running."
  fi
}

cmd_status() {
  if health; then
    echo "pg16-local: healthy on 127.0.0.1:${PORT} (data: $PGDATA)"
    echo "CI_POSTGRES_URL=$(pg_url)"
  elif "$PGBIN/pg_ctl" -D "$PGDATA" status >/dev/null 2>&1; then
    echo "pg16-local: server process up but health check failed (auth/db mismatch?); data: $PGDATA"
    exit 1
  else
    echo "pg16-local: not running (data: $PGDATA)"
    exit 1
  fi
}

case "${1:-start}" in
  start) cmd_start ;;
  stop) cmd_stop ;;
  status) cmd_status ;;
  restart) cmd_stop; cmd_start ;;
  url) pg_url ;;
  *) echo "usage: $0 [start|stop|status|restart|url]" >&2; exit 2 ;;
esac