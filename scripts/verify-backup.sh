#!/bin/sh
set -eu
: "${DATABASE_URL:?Set DATABASE_URL for the source database}"
: "${BACKUP_FILE:?Set BACKUP_FILE to an approved local path}"
if [ -n "${RESTORE_DATABASE_URL:-}" ]; then
  : "${CONFIRM_DISPOSABLE_RESTORE:?Set CONFIRM_DISPOSABLE_RESTORE=YES_DROP_PUBLIC_SCHEMA only for the disposable target}"
  [ "$CONFIRM_DISPOSABLE_RESTORE" = "YES_DROP_PUBLIC_SCHEMA" ] || { echo 'Explicit destructive restore confirmation did not match' >&2; exit 2; }
  node scripts/validate-restore-target.mjs "$RESTORE_DATABASE_URL"
fi
command -v pg_dump >/dev/null
command -v pg_restore >/dev/null
umask 077
pg_dump --format=custom --no-owner --no-acl "$DATABASE_URL" --file "$BACKUP_FILE"
pg_restore --list "$BACKUP_FILE" >/dev/null
printf '{"check":"backup_archive","status":"ok","bytes":%s}\n' "$(wc -c < "$BACKUP_FILE" | tr -d ' ')"
if [ -n "${RESTORE_DATABASE_URL:-}" ]; then
  psql "$RESTORE_DATABASE_URL" -v ON_ERROR_STOP=1 -c 'DROP SCHEMA public CASCADE; CREATE SCHEMA public;'
  pg_restore --no-owner --no-acl --exit-on-error --dbname "$RESTORE_DATABASE_URL" "$BACKUP_FILE"
  printf '{"check":"disposable_restore","status":"ok"}\n'
else
  printf '{"check":"disposable_restore","status":"not_run"}\n'
fi
