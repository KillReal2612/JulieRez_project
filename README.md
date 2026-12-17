# Сайт-портфолио Юлии Резниченко

Монорепо: сайт, бэкенд формы заявок, админка и деплой.

| Папка | Что внутри |
|---|---|
| `site/` | Astro — статический сайт-портфолио |
| `api/` | PHP 8.3 + Symfony — приём заявок (`POST /api/leads`), API админки, уведомления |
| `admin/` | Angular + Angular Material — админка (заявки) |
| `deploy/` | выкладка на Selectel без Docker: `release.sh`, скрипты сервера, конфиги nginx, php-fpm и PostgreSQL |
| `docs/` | `HANDOFF.md` (точка входа), `UI_SPEC.md`, `SEO_SPEC.md`, `PRIVACY_POLICY.md`, `PROGRESS.md` (история дизайна) |
| `assets/` | исходные картинки и JSON-данные из дизайн-этапа (не редактировать) |
| `assets-optimized/` | этап А сжатия (`site/scripts/compress-assets.py`): те же пути и имена, источник картинок для сборки |
| `tools/` | скрипты дизайн-этапа для Figma, к сборке сайта не относятся |

Начинать с `docs/HANDOFF.md`. Макет: Figma `OO6UNz1GxmAkNBEoUobhlv`.

Ветки: `main` — разработка, `release` — то, что лежит на сервере (`docs/HANDOFF.md` §11.4).

## Деплой

VPS Selectel (Ubuntu 24.04, 2 ГБ RAM), без Docker: nginx + php8.3-fpm + PostgreSQL 16. Всё собирается локально, сервер только забирает готовое.

```bash
deploy/release.sh --push                                          # свой компьютер: сборка → ветка release → GitHub
ssh julierez@<сервер> /srv/julierez/app/deploy/server/deploy.sh   # сервер: git reset на release, миграции, кэш
```

Откат — `deploy.sh <коммит release>`. Первая установка сервера, HTTPS, бэкапы и проверки — [`deploy/README.md`](deploy/README.md).
Секреты в git не коммитятся: только `.env.example`.
