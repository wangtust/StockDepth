#!/usr/bin/env bash
# Local PostgreSQL 16 for CI integration tests (CONTRACTS §4, main be81a50).
#
# Idempotent facility manager: safe to run from any worktree, repeatedly.
# Provides start/stop/status/restart/url with SELF-HEALING: start and status
# verify the stockdepth_ci role and the stockdepth_ci_admin database exist and
# rebuild them when missing (a 2026-12-31 cleanup accident with a LIKE
# 'stockdepth_ci_%' pattern — where '_' is a LIKE wildcard — dropped the
# bootstrap database; see docs/refactor/notes/w4-ci-pg.md §6).
#
# Facility contract (supervisor broadcast, 2026-12-31):
#   host/port : 127.0.0.1:25432          (override: SD_CI_PG_PORT)
#   role      : stockdepth_ci (superuser, local-only disposable)
#   password  : ci-disposable-password   (matches the repo CI container)
#   database  : stockdepth_ci_admin      (owner: stockdepth_ci)
#   CI_POSTGRES_URL=postgres://stockdepth_ci:ci-disposable-password@127.0.0.1:25432/stockdepth_ci_admin
#
# The facility manages ONLY the role and the entry database above. Other
# databases on this instance (including any stockdepth_wN) are never touched.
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

server_running() { "$PGBIN/pg_ctl" -D "$PGDATA" status >/dev/null 2>&1; }

# Healthy = TCP accepting connections AND the contract role/database/auth work.
health() {
  "$PGBIN/pg_isready" -h 127.0.0.1 -p "$PORT" -q 2>/dev/null &&
  PGPASSWORD="$CI_PASSWORD" "$PGBIN/psql" -h 127.0.0.1 -p "$PORT" -U "$CI_USER" -d "$CI_DB" \
    -tAc 'SELECT 1' >/dev/null 2>&1
}

socket_psql() {
  "$PGBIN/psql" -h "$BASE_DIR" -p "$PORT" -U "$CI_USER" -d postgres -v ON_ERROR_STOP=1 "$@"
}

tcp_probe() {
  PGPASSWORD="$CI_PASSWORD" "$PGBIN/psql" -h 127.0.0.1 -p "$PORT" -U "$CI_USER" -d "$CI_DB" \
    -tAc 'SELECT 1' >/dev/null 2>&1
}

start_server() {
  mkdir -p "$BASE_DIR"
  if [ ! -s "$PGDATA/PG_VERSION" ]; then
    echo "pg16-local: initializing cluster at $PGDATA ..."
    "$PGBIN/initdb" -D "$PGDATA" -U "$CI_USER" --auth-local=trust --auth-host=scram-sha-256 -E UTF8 >>"$LOGFILE" 2>&1
  fi
  echo "pg16-local: starting server on 127.0.0.1:${PORT} (log: $LOGFILE) ..."
  "$PGBIN/pg_ctl" -D "$PGDATA" -l "$LOGFILE" \
    -o "-p ${PORT} -c listen_addresses=127.0.0.1 -k ${BASE_DIR}" -w start
}

# Self-healing core: guarantee role + entry database + contract password.
# Only ever touches $CI_USER and $CI_DB; every other database is left alone.
ensure_facility() {
  local repaired=""
  # 1) Role missing (e.g. dropped) -> single-user mode rebuild. This is the
  #    only repair that requires a server stop; the data is disposable.
  if ! socket_psql -tAc "SELECT 1 FROM pg_roles WHERE rolname='${CI_USER}'" 2>/dev/null | grep -q 1; then
    echo "pg16-local: role ${CI_USER} missing — repairing via single-user mode ..." >&2
    "$PGBIN/pg_ctl" -D "$PGDATA" stop -m fast >/dev/null 2>&1 || true
    if ! {
      printf 'CREATE ROLE "%s" LOGIN SUPERUSER PASSWORD ' "$CI_USER"
      printf "'%s';\n" "$CI_PASSWORD"
    } | "$PGBIN/postgres" --single -D "$PGDATA" >>"$LOGFILE" 2>&1; then
      echo "pg16-local: single-user role repair FAILED. The data directory is disposable:" >&2
      echo "  $0 stop && rm -rf $PGDATA && $0 start" >&2
      exit 1
    fi
    start_server
    repaired="${repaired} role"
  fi
  # 2) Entry database missing (the 2026-12-31 accident shape) -> recreate.
  if ! socket_psql -tAc "SELECT 1 FROM pg_database WHERE datname='${CI_DB}'" 2>/dev/null | grep -q 1; then
    echo "pg16-local: database ${CI_DB} missing — recreating (owner ${CI_USER}) ..." >&2
    socket_psql -c "CREATE DATABASE \"${CI_DB}\" OWNER \"${CI_USER}\";" >/dev/null
    repaired="${repaired} database"
  fi
  # 3) Contract password: reset only when the TCP probe fails (auth drift).
  if ! tcp_probe; then
    socket_psql -c "ALTER USER \"${CI_USER}\" WITH PASSWORD '${CI_PASSWORD}';" >/dev/null
    repaired="${repaired} password"
  fi
  if [ -n "$repaired" ]; then
    echo "pg16-local: repaired:${repaired}" >&2
  fi
  health
}

cmd_start() {
  if server_running; then
    if ensure_facility; then
      echo "pg16-local: running and healthy on 127.0.0.1:${PORT}."
      echo "CI_POSTGRES_URL=$(pg_url)"
      return 0
    fi
  else
    start_server
    if ensure_facility; then
      echo "pg16-local: READY."
      echo "CI_POSTGRES_URL=$(pg_url)"
      return 0
    fi
  fi
  echo "pg16-local: started but health check failed; inspect $LOGFILE" >&2
  exit 1
}

cmd_stop() {
  if server_running; then
    "$PGBIN/pg_ctl" -D "$PGDATA" stop -m fast
  else
    echo "pg16-local: not running."
  fi
}

cmd_status() {
  if ! server_running; then
    echo "pg16-local: not running (data: $PGDATA). Run '$0 start'."
    exit 1
  fi
  if ensure_facility; then
    echo "pg16-local: healthy on 127.0.0.1:${PORT} (data: $PGDATA)"
    echo "CI_POSTGRES_URL=$(pg_url)"
  else
    echo "pg16-local: degraded — server up but health check failed; inspect $LOGFILE" >&2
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