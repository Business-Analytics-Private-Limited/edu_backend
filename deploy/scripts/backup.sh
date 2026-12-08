#!/usr/bin/env bash
# Backs up every EduPlatform database and the uploaded files, together (ADR-0041):
# the databases point to the files, so one without the other is incomplete.
#   ./deploy/scripts/backup.sh            (cron runs it every night, see the deploy guide)
# Writes BACKUP_DIR/<date-time>/: globals.sql (roles), one <database>.dump per database
# (pg_dump custom format, for pg_restore) and files.tar.gz. Keeps BACKUP_KEEP_DAYS days.
# With BACKUP_REMOTE set, also copies the folder there with rclone.
set -euo pipefail
cd "$(dirname "$0")/.."
set -a; . ./.env; set +a

BACKUP_DIR="${BACKUP_DIR:-/opt/eduplatform/backups}"
STAMP="$(date +%Y-%m-%d_%H%M)"
TARGET="$BACKUP_DIR/$STAMP"
mkdir -p "$TARGET"
chmod 700 "$BACKUP_DIR"

compose() { docker compose -f docker-compose.prod.yml "$@"; }

# Roles (without them a restore on a new server has no edu_app / edu_owner).
compose exec -T postgres pg_dumpall -U postgres --globals-only > "$TARGET/globals.sql"

# Every service's database, found by name so a new service is backed up without editing this.
DATABASES="$(compose exec -T postgres psql -U postgres -Atc \
  "select datname from pg_database where datname like 'eduplatform\_%' order by 1")"
for db in $DATABASES; do
  compose exec -T postgres pg_dump -U postgres -Fc "$db" > "$TARGET/$db.dump"
done

# Uploaded files (student documents, logos), from the Files service's volume.
compose exec -T files tar czf - -C /data/storage . > "$TARGET/files.tar.gz"

echo "Backup written: $TARGET ($(du -sh "$TARGET" | cut -f1))"

# Old backups go after BACKUP_KEEP_DAYS days.
find "$BACKUP_DIR" -mindepth 1 -maxdepth 1 -type d -mtime "+${BACKUP_KEEP_DAYS:-14}" -exec rm -rf {} +

# A copy somewhere else: a backup on the same server is lost with the server.
if [ -n "${BACKUP_REMOTE:-}" ]; then
  rclone copy "$TARGET" "$BACKUP_REMOTE/$STAMP"
  echo "Copied to $BACKUP_REMOTE/$STAMP"
fi
