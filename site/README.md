# site — Astro

Статический сайт-портфолио. Сборка локально (`npm run build` → `dist/`), на сервере только статика.
Страницы и URL — `docs/HANDOFF.md` §2, поведение — `docs/UI_SPEC.md`, SEO и форма — `docs/SEO_SPEC.md`.

## Окружение

Node ≥ 22.23.4 (Astro 7). Версия проекта — `.node-version` в корне: 26.14.0 LTS (системный Node на Mac автора обновлён до неё 2026-12-09).

```sh
npm ci
```

## Команды

| | |
|---|---|
| `npm run dev` | dev-сервер http://localhost:4321 |
| `npm run build` | `astro check` + сборка в `dist/` |
| `npm run preview` | превью сборки (в Astro 7 уходит в фон; остановить — `npx astro preview stop`) |
| `python3 -I scripts/compress-assets.py` | этап А сжатия: `../assets` → `../assets-optimized` (только чтение исходников, сверка SHA-256) |
| `npm run tokens` | пересобрать `src/styles/tokens.css` и `typography.css` из `figma-tokens.json` |

## Стили

| Файл | Что | Правка |
|---|---|---|
| `src/styles/figma-tokens.json` | снимок переменных и текстовых стилей Figma | только новой выгрузкой из Figma |
| `tokens.css`, `typography.css` | CSS-переменные цветов/радиусов, классы `.t-*` | генерируются, руками не править |
| `motion.css` | `--dur-*`, `--ease-*`, пружины, reduced-motion (UI_SPEC §3.1) | вручную |
| `glass.css` | `.glass-header|button|card|rim`, фолбэки (UI_SPEC §3.2, SEO_SPEC §6.5) | вручную |
| `base.css` | сброс, `.container`, фокус, брейкпоинты | вручную |

Текстовые стили: на 390 и 1440 размеры = Figma, между ними — плавно (`clamp`). Имена: `Body/L Regular` → `.t-body-l-regular`.
Брейкпоинты: mobile < 768, tablet 768–1023, desktop ≥ 1024. Шрифт Inter — Fonts API Astro (`astro.config.mjs`), self-hosted.
