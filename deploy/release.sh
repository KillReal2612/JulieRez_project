#!/usr/bin/env bash
# Сборка релиза на своём компьютере → коммит в orphan-ветку `release` (docs/HANDOFF.md §11.4).
#
#   deploy/release.sh           собрать и закоммитить в release
#   deploy/release.sh --push    то же + git push origin release
#
# Релиз собирается из закоммиченного состояния: в site/, assets-optimized/, admin/, api/, deploy/ не должно быть правок.
# Содержимое ветки release:
#   site/     ← site/dist (npm run build = astro check + astro build)
#   admin/    ← admin/dist/admin/browser (ng build), поддомен admin.julierez.ru
#   api/      ← api/ из HEAD + vendor/ без dev-зависимостей, без tests/
#   deploy/   ← конфиги nginx / php-fpm / PostgreSQL и скрипты сервера
#   RELEASE   ← коммит main и его заголовок
set -euo pipefail

die() { echo "release: $*" >&2; exit 1; }

PUSH=0
case "${1:-}" in
  "") ;;
  --push) PUSH=1 ;;
  *) die "неизвестный аргумент: $1 (есть только --push)" ;;
esac

ROOT=$(git rev-parse --show-toplevel)
cd "$ROOT"

command -v composer >/dev/null || die "нужен composer"
command -v rsync >/dev/null || die "нужен rsync"
[[ -z "$(git status --porcelain -- site assets-optimized admin api deploy)" ]] \
  || die "в site/, assets-optimized/, admin/, api/ или deploy/ есть незакоммиченные изменения — сначала коммит"
[[ -d admin/node_modules ]] || die "в admin/ не установлены зависимости: (cd admin && npm ci)"

SRC=$(git rev-parse HEAD)
SRC_SHORT=$(git rev-parse --short HEAD)
SUBJECT=$(git log -1 --format=%s HEAD)

TMP=$(mktemp -d "${TMPDIR:-/tmp}/julierez-release.XXXXXX")
WT="$TMP/worktree"
STAGE="$TMP/stage"
cleanup() {
  git worktree remove --force "$WT" >/dev/null 2>&1 || true
  rm -rf "$TMP"
}
trap cleanup EXIT

echo "→ Сайт: npm run build"
(cd site && npm run build)
[[ -f site/dist/index.html && -f site/dist/404.html ]] || die "в site/dist нет index.html или 404.html"

echo "→ Админка: ng build"
(cd admin && npm run build)
[[ -f admin/dist/admin/browser/index.html ]] || die "в admin/dist/admin/browser нет index.html"

echo "→ API: composer install --no-dev"
mkdir -p "$STAGE"
git archive "$SRC" api deploy | tar -x -C "$STAGE"
(cd "$STAGE/api" && composer install --no-dev --optimize-autoloader --no-interaction --no-progress --no-scripts)
rm -rf "$STAGE/api/tests" "$STAGE/api/phpunit.dist.xml" "$STAGE/api/bin/phpunit"
rsync -a site/dist/ "$STAGE/site/"
rsync -a admin/dist/admin/browser/ "$STAGE/admin/"
printf 'main %s\nsubject %s\n' "$SRC" "$SUBJECT" > "$STAGE/RELEASE"   # время сборки — в дате коммита

echo "→ Ветка release"
git fetch --quiet origin release 2>/dev/null || true
REMOTE=$(git rev-parse -q --verify refs/remotes/origin/release || true)
LOCAL=$(git rev-parse -q --verify refs/heads/release || true)
if [[ -n "$REMOTE" && -n "$LOCAL" && "$REMOTE" != "$LOCAL" ]]; then
  if git merge-base --is-ancestor "$LOCAL" "$REMOTE"; then
    git branch -f release "$REMOTE"          # кто-то выкатил с другого компьютера — догоняем
  elif ! git merge-base --is-ancestor "$REMOTE" "$LOCAL"; then
    die "локальная release разошлась с origin/release — разобраться вручную"
  fi
fi
if git rev-parse -q --verify refs/heads/release >/dev/null; then
  git worktree add --quiet "$WT" release
elif [[ -n "$REMOTE" ]]; then
  git worktree add --quiet -b release "$WT" "$REMOTE"
else
  git worktree add --quiet --orphan -b release "$WT"   # первый релиз, git ≥ 2.42
fi

# --checksum: сравнение по содержимому, а не по размеру и времени изменения
rsync -a --checksum --delete --exclude=.git "$STAGE/" "$WT/"
git -C "$WT" add -A --force                            # vendor/ закрыт api/.gitignore — в релизе он нужен
if git -C "$WT" diff --cached --quiet; then
  echo "release: файлы не изменились, коммит не нужен"
else
  git -C "$WT" commit --quiet -m "release: $SRC_SHORT $SUBJECT"
  echo "release: $(git -C "$WT" rev-parse --short HEAD) ← main $SRC_SHORT"
fi

if (( PUSH )); then
  git push origin release
  echo "На сервере: /srv/julierez/app/deploy/server/deploy.sh"
else
  echo "Дальше: git push origin release, затем на сервере /srv/julierez/app/deploy/server/deploy.sh"
fi
