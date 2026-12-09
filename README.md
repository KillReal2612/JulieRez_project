# Сайт-портфолио Юлии Резниченко

Монорепо: сайт, бэкенд формы заявок, админка и деплой.

| Папка | Что внутри |
|---|---|
| `site/` | Astro — статический сайт-портфолио |
| `api/` | PHP 8.3 + Symfony — приём заявок (`POST /api/leads`), API админки, уведомления |
| `admin/` | Angular + Angular Material — админка (заявки) |
| `deploy/` | Docker Compose, nginx, Dockerfile для php-fpm, `.env.example`, скрипты деплоя |
| `docs/` | `HANDOFF.md` (точка входа), `UI_SPEC.md`, `SEO_SPEC.md`, `PRIVACY_POLICY.md`, `PROGRESS.md` (история дизайна) |
| `assets/` | исходные картинки и JSON-данные из дизайн-этапа (не редактировать) |
| `assets-optimized/` | этап А сжатия (`site/scripts/compress-assets.py`): те же пути и имена, источник картинок для сборки |
| `tools/` | скрипты дизайн-этапа для Figma, к сборке сайта не относятся |

Начинать с `docs/HANDOFF.md`. Макет: Figma `OO6UNz1GxmAkNBEoUobhlv`.

Ветки: `main` — разработка, `release` — то, что лежит на сервере (`docs/HANDOFF.md` §11.4).
Секреты в git не коммитятся: только `.env.example`.
