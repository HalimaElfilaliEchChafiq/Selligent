#!/usr/bin/env bash
# =============================================================================
# backup-db.sh — PostgreSQL database backup for Selligent
#
# Usage:
#   bash infrastructure/scripts/backup-db.sh
#   bash infrastructure/scripts/backup-db.sh /custom/backup/dir
#
# Environment variables (read from environment or .env file):
#   DATABASE_HOST      — PostgreSQL host        (default: localhost)
#   DATABASE_PORT      — PostgreSQL port        (default: 5432)
#   DATABASE_USERNAME  — PostgreSQL user
#   DATABASE_PASSWORD  — PostgreSQL password
#   DATABASE_NAME      — Database name
#
# Output:
#   Backup file: <BACKUP_DIR>/selligent_<DBNAME>_<TIMESTAMP>.sql.gz
# =============================================================================
set -euo pipefail
IFS=$'\n\t'

# ── Load .env if it exists and variables are not already set ──────────────────
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="${SCRIPT_DIR}/../../.env"
if [[ -f "$ENV_FILE" ]]; then
  # shellcheck source=/dev/null
  set -a
  source "$ENV_FILE"
  set +a
fi

# ── Configuration ─────────────────────────────────────────────────────────────
DB_HOST="${DATABASE_HOST:-localhost}"
DB_PORT="${DATABASE_PORT:-5432}"
DB_USER="${DATABASE_USERNAME:?ERROR: DATABASE_USERNAME is required}"
DB_PASS="${DATABASE_PASSWORD:?ERROR: DATABASE_PASSWORD is required}"
DB_NAME="${DATABASE_NAME:?ERROR: DATABASE_NAME is required}"

BACKUP_DIR="${1:-/var/backups/selligent}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
BACKUP_FILE="${BACKUP_DIR}/selligent_${DB_NAME}_${TIMESTAMP}.sql.gz"

# ── Pre-flight checks ──────────────────────────────────────────────────────────
command -v pg_dump &>/dev/null || { echo "ERROR: pg_dump not found in PATH"; exit 1; }
command -v gzip    &>/dev/null || { echo "ERROR: gzip not found in PATH";    exit 1; }

mkdir -p "$BACKUP_DIR"

# ── Run backup ────────────────────────────────────────────────────────────────
echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] Starting backup of ${DB_NAME} → ${BACKUP_FILE}"

PGPASSWORD="$DB_PASS" pg_dump \
  --host="$DB_HOST" \
  --port="$DB_PORT" \
  --username="$DB_USER" \
  --dbname="$DB_NAME" \
  --format=plain \
  --no-password \
  | gzip > "$BACKUP_FILE"

BACKUP_SIZE="$(du -sh "$BACKUP_FILE" | cut -f1)"
echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] Backup complete. Size: ${BACKUP_SIZE}. File: ${BACKUP_FILE}"

# ── Prune backups older than 30 days ─────────────────────────────────────────
find "$BACKUP_DIR" -name "selligent_${DB_NAME}_*.sql.gz" -mtime +30 -delete && \
  echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] Pruned backups older than 30 days"
