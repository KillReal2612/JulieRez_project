#!/usr/bin/env bash
# Ежедневный дамп PostgreSQL. Запуск из crontab пользователя julierez (deploy/README.md, «Бэкапы»).
# Вход в БД по peer-аутентификации: системный пользователь julierez = роль julierez, пароль не нужен.
# В дампе персональные данные заявок: хранить не дольше BACKUP_KEEP_DAYS и только в РФ (PRIVACY_POLICY).
set -euo pipefail

dir=${BACKUP_DIR:-/srv/julierez/backups}
keep=${BACKUP_KEEP_DAYS:-14}
db=${PGDATABASE:-julierez}

umask 077
mkdir -p "$dir"
file="$dir/$db-$(date -u +%Y%m%d-%H%M%S).dump"

pg_dump --format=custom --no-owner --file="$file.part" "$db"
mv "$file.part" "$file"
find "$dir" -name "$db-*.dump" -mtime "+$keep" -delete

# Копия вне сервера: Selectel Object Storage через rclone (remote настраивается `rclone config`).
if [[ -n "${RCLONE_REMOTE:-}" ]]; then
  rclone copy "$file" "$RCLONE_REMOTE"
  rclone delete --min-age "${keep}d" "$RCLONE_REMOTE"
fi

echo "backup: $file ($(du -h "$file" | cut -f1))"
