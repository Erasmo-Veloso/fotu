#!/bin/sh
set -eu
root=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT HUP INT TERM
mkdir "$tmp/bin"
cat > "$tmp/bin/pg_dump" <<'EOF'
#!/bin/sh
echo dump >> "$CALLS"
while [ "$#" -gt 0 ]; do if [ "$1" = --file ]; then shift; : > "$1"; fi; shift; done
EOF
cat > "$tmp/bin/pg_restore" <<'EOF'
#!/bin/sh
echo restore >> "$CALLS"
EOF
cat > "$tmp/bin/psql" <<'EOF'
#!/bin/sh
echo psql >> "$CALLS"
EOF
chmod +x "$tmp/bin/pg_dump" "$tmp/bin/pg_restore" "$tmp/bin/psql"
export PATH="$tmp/bin:$PATH" CALLS="$tmp/calls"
run() { env DATABASE_URL='postgresql://source:secret@localhost:5432/source' BACKUP_FILE="$tmp/backup.dump" "$@" sh "$root/scripts/verify-backup.sh"; }
unsafe='postgresql://fotu_restore_check@localhost:5432/other/fotu_restore_check'
for url in \
  'postgresql://fotu_restore_check@evil.example:5432/fotu_restore_check' \
  'postgresql://other@localhost:5432/fotu_restore_check' \
  'postgresql://fotu_restore_check@localhost:5433/fotu_restore_check' \
  'postgresql://fotu_restore_check@localhost:5432/other?dbname=fotu_restore_check' \
  'postgresql://fotu_restore_check@localhost:5432/fotu_restore_check?options=-csearch_path=public' \
  'postgresql://fotu_restore_check@localhost:5432/fotu_restore_check#fotu_restore_check' \
  "$unsafe"; do
  if RESTORE_DATABASE_URL="$url" CONFIRM_DISPOSABLE_RESTORE=YES_DROP_PUBLIC_SCHEMA run >/dev/null 2>&1; then echo 'unsafe target accepted' >&2; exit 1; fi
done
[ ! -e "$tmp/calls" ] || { echo 'unsafe target reached database tools' >&2; exit 1; }
if RESTORE_DATABASE_URL='postgresql://fotu_restore_check@localhost:5432/fotu_restore_check' run >/dev/null 2>&1; then echo 'missing confirmation accepted' >&2; exit 1; fi
[ ! -e "$tmp/calls" ] || { echo 'unconfirmed restore reached database tools' >&2; exit 1; }
RESTORE_DATABASE_URL='postgresql://fotu_restore_check:secret@localhost:5432/fotu_restore_check' CONFIRM_DISPOSABLE_RESTORE=YES_DROP_PUBLIC_SCHEMA run >/dev/null
grep -q '^psql$' "$tmp/calls"
echo 'backup restore safety checks passed'
