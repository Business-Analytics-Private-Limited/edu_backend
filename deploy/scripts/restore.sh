#!/usr/bin/env bash
# Puts a backup made by backup.sh back: REPLACES every database and the uploaded files.
#   ./deploy/scripts/restore.sh /opt/eduplatform/backups/2026-12-08_0200
# The apps are stopped while it runs. Try it on a test server first.
set -euo pipefail
cd "$(dirname "$0")/.."
SOURCE="${1:?Give the backup folder, e.g. /opt/eduplatform/backups/2026-12-08_0200}"
[ -f "$SOURCE/globals.sql" ] || { echo "$SOURCE is not a backup folder."; exit 1; }

compose() { docker compose -f docker-compose.prod.yml "$@"; }

read -r -p "This REPLACES all data with the backup in $SOURCE. Type RESTORE to go on: " answer
[ "$answer" = "RESTORE" ] || { echo "Stopped; nothing changed."; exit 1; }

# Only PostgreSQL and Files run during the restore.
compose stop gateway web admin tenant identity academic students attendance evaluation audit portal
compose up -d postgres files

# Roles first ("already exists" errors are fine on the same server).
compose exec -T postgres psql -U postgres -q < "$SOURCE/globals.sql" || true

for dump in "$SOURCE"/*.dump; do
  db="$(basename "$dump" .dump)"
  echo "Restoring $db"
  compose exec -T postgres psql -U postgres -qc "drop database if exists $db with (force)"
  compose exec -T postgres psql -U postgres -qc "create database $db owner edu_owner"
  compose exec -T postgres psql -U postgres -qc "grant connect on database $db to edu_app"
  compose exec -T postgres pg_restore -U postgres -d "$db" --no-owner --role=edu_owner < "$dump"
done

echo "Restoring uploaded files"
compose exec -T files sh -c 'find /data/storage -mindepth 1 -delete && tar xzf - -C /data/storage' \
  < "$SOURCE/files.tar.gz"

# Brings everything back (the migrate step also sets the role passwords from .env again).
compose up -d
echo "Restore finished. Check https://$(grep '^APP_DOMAIN=' .env | cut -d= -f2)"
