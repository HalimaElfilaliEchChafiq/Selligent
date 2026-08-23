#!/usr/bin/env bash
# =============================================================================
# restore-db.sh — PostgreSQL database restore for Selligent
#
# Usage:
#   bash infrastructure/scripts/restore-db.sh <backup-file.sql.gz>
#
# Example:
#   bash infrastructure/scripts/restore-db.sh \
#     /var/backups/selligent/selligent_selligent_dev_20260823_020000.sql.gz
#
# Environment variables (read from environment or .env file):
#   DATABASE_HOST      — PostgreSQL host        (default: localhost)
#   DATABASE_PORT      — PostgreSQL port        (default: 5432)
#   DATABASE_USERNAME  — PostgreSQL user
#   DATABASE_PASSWORD  — PostgreSQL password
#   DATABASE_NAME      — Target database name
#
# WARNING: This script drops and recreates the target database.
#          Confirm the database name before running in production.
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

BACKUP_FILE="${1:?ERROR: Backup file path is required as first argument}"

# ── Pre-flight checks ──────────────────────────────────────────────────────────
command -v psql    &>/dev/null || { echo "ERROR: psql not found in PATH";    exit 1; }
command -v gunzip  &>/dev/null || { echo "ERROR: gunzip not found in PATH";  exit 1; }

[[ -f "$BACKUP_FILE" ]] || { echo "ERROR: Backup file not found: $BACKUP_FILE"; exit 1; }

# ── Safety prompt ─────────────────────────────────────────────────────────────
echo ""
echo "⚠️  WARNING: This will DROP and RECREATE the database: ${DB_NAME} on ${DB_HOST}:${DB_PORT}"
echo "   Backup file: ${BACKUP_FILE}"
echo ""
read -r -p "Type the database name to confirm: " CONFIRM_NAME

if [[ "$CONFIRM_NAME" != "$DB_NAME" ]]; then
  echo "Aborted — database names do not match."
  exit 1
fi

export PGPASSWORD="$DB_PASS"

# ── Drop and recreate the database ───────────────────────────────────────────
echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] Dropping database ${DB_NAME}..."
psql --host="$DB_HOST" --port="$DB_PORT" --username="$DB_USER" \
  --dbname="postgres" \
  --command="DROP DATABASE IF EXISTS \"${DB_NAME}\";" \
  --no-password

echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] Creating database ${DB_NAME}..."
psql --host="$DB_HOST" --port="$DB_PORT" --username="$DB_USER" \
  --dbname="postgres" \
  --command="CREATE DATABASE \"${DB_NAME}\" OWNER \"${DB_USER}\";" \
  --no-password

# ── Enable required extensions ────────────────────────────────────────────────
psql --host="$DB_HOST" --port="$DB_PORT" --username="$DB_USER" \
  --dbname="$DB_NAME" \
  --command="CREATE EXTENSION IF NOT EXISTS vector; CREATE EXTENSION IF NOT EXISTS \"uuid-ossp\";" \
  --no-password

# ── Restore from backup ───────────────────────────────────────────────────────
echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] Restoring from ${BACKUP_FILE}..."
gunzip --keep --stdout "$BACKUP_FILE" | \
  psql --host="$DB_HOST" --port="$DB_PORT" --username="$DB_USER" \
       --dbname="$DB_NAME" --no-password

echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] Restore complete. Database: ${DB_NAME}"
