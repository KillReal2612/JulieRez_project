#!/usr/bin/env bash
# Выкладка на сервере от пользователя julierez (deploy/README.md).
#
#   deploy/server/deploy.sh            свежий origin/release
#   deploy/server/deploy.sh <коммит>   откат на коммит ветки release (схема БД при этом не откатывается)
#
# Сборки на сервере нет: ветка release уже содержит site/ и api/vendor/.
set -euo pipefail

# Весь код внутри функции: bash прочитает его целиком до git reset, который перезаписывает этот файл.
main() {
  local app=${APP_DIR:-/srv/julierez/app}
  local shared=${SHARED_DIR:-/srv/julierez/shared}
  local php=${PHP_BIN:-php}

  cd "$app"
  [[ -f "$shared/api.env.local" ]] || { echo "deploy: нет $shared/api.env.local" >&2; exit 1; }

  git fetch --quiet origin release
  local target=${1:-origin/release}
  local before
  before=$(git rev-parse HEAD)
  git reset --quiet --hard "$target"

  # Секреты лежат вне репозитория. .env — только значения по умолчанию, всё боевое задаёт .env.local.
  ln -sfn "$shared/api.env.local" api/.env.local
  cp api/.env.example api/.env
  grep -qxF /api/.env .git/info/exclude 2>/dev/null || echo /api/.env >> .git/info/exclude

  "$php" api/bin/console doctrine:migrations:migrate --no-interaction --allow-no-migration
  "$php" api/bin/console cache:clear
  # Файлы-маркеры коротких ссылок для nginx (location @shortlink) — из базы; без SHORTLINK_MARKERS_DIR команда ничего не делает
  "$php" api/bin/console app:links:sync

  echo "deploy: $(git rev-parse --short "$before") → $(git rev-parse --short HEAD), $(sed -n 's/^subject //p' RELEASE)"

  if ! git diff --quiet "$before" HEAD -- deploy/nginx deploy/php-fpm deploy/postgresql; then
    echo "deploy: изменились конфиги в deploy/ — скопировать и перезагрузить вручную (deploy/README.md, «Конфиги»):"
    git diff --stat "$before" HEAD -- deploy/nginx deploy/php-fpm deploy/postgresql
  fi
}

main "$@"
exit
