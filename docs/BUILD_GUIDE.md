# BUILD_GUIDE — правила вёрстки страниц (этап 5)

Читать вместе с `docs/HANDOFF.md` (экраны, ID), `docs/UI_SPEC.md` (поведение), `docs/SEO_SPEC.md` (URL, мета, заголовки, alt, JSON-LD).

## Окружение
- Сайт — `site/` (Astro 7, TypeScript strict). Node 26 системный.
- Dev-сервер уже запущен: **http://127.0.0.1:4321** (hot reload). Не останавливать. Если не отвечает: `cd site && npx astro dev --port 4321 --host 127.0.0.1`.
- Проверка типов своих файлов: `cd site && npx astro check`.
- **Не коммитить** — коммитит координатор.

## Владение файлами
Каждый исполнитель правит **только свои файлы** (перечислены в задании) и может создавать новые в своей папке `src/components/<группа>/`. Общие файлы (`src/layouts/*`, `src/components/layout/*`, `src/components/ui/*`, `src/components/sections/ContactForm.astro`, `src/styles/*`, `src/scripts/modal.ts|gallery.ts|motion.ts`, `src/lib/*`, `src/data/site.ts`, `astro.config.mjs`) **не менять** — если нужна правка, описать её в итоговом отчёте.

## Что уже есть
- `BaseLayout` (`@/layouts/BaseLayout.astro`): props `title`, `description`, `noindex`, `form` (форма «Связаться» `#form` перед футером, по умолчанию true), `ogType`, `ogImage`, `canonicalPath`; слот `head` для JSON-LD. Шапка, форма и футер уже внутри — на странице их не добавлять.
- Шапка `position: fixed` поверх контента (desktop: top 38, высота 62; mobile: top 16, высота 56) — первый блок страницы сам задаёт верхний отступ как в макете.
- `Img` (`@/components/ui/Img.astro`): `<Img src="visual/glinka/01.jpg" alt="…" sizes="…" priority? class? position? />` — `<picture>` AVIF/WebP/JPEG + srcset. `src` — путь **от `assets/`** (берётся оптимизированная копия из `assets-optimized/`), либо `local:<файл>` из `site/src/assets/images/`. Первое изображение экрана — `priority`.
- `Modal` (`@/components/ui/Modal.astro`): `<Modal id labelledby>…</Modal>`, открытие — `data-modal-open="<id>"` на кнопке/ссылке или `window.jrModal.open(id, trigger)`; события `modal:open`/`modal:close` на `<dialog>`; `jrModal.swap(from, to)` — переход к соседней. Desktop-окно 1160×≤780 r28 белое; mobile — bottom sheet. Внутреннюю раскладку (отступы 56/64/48/48, колонки 580 + 420, gap 48) задаёт содержимое.
- `Gallery` (`@/components/ui/Gallery.astro`): слайдер в модалке, `slides=[{src, alt, caption?}]`, `width`, `viewportHeight`, `mediaWidth`.
- `IconButton` (`close|prev|next`), `Dots` (`count`, `active`).
- Карусель карточек: разметка `[data-carousel] > [data-carousel-track]` (+ `[data-carousel-prev|next]`, `Dots`), скрипт — `import { initCarousels } from '@/scripts/gallery'; initCarousels();` в `<script>` компонента.
- Общие секции: `ContactForm` (в layout), `MatchSection` (`@/components/sections/MatchSection.astro`, без props), `KeyCases` (`variant: 'home'|'approach'|'cases'`), `PracticeBento` (`exclude?: 'visual'|'shoots'|'reels'|'design'`). Пока это заготовки — их доделывает отдельный исполнитель; страницы просто подключают их в нужном месте.
- `VkVideo` (`@/components/media/VkVideo.astro`): фасад плеера VK — `embed`, `poster` (путь от assets/), `title`, `clipUrl`, слот — оверлей «титр в кадре»; CSS-переменная `--vk-radius`; остановить все ролики в области — `el.dispatchEvent(new Event('vk:stop', {bubbles:true}))`.
- Данные и ссылки — `@/data/site` (`ROUTES`, `CONTACTS`, `NAV`). Все внутренние ссылки — через `ROUTES`.

## Стили
- Токены: `var(--bg-page)`, `--bg-surface`, `--bg-surface-glass`, `--bg-glass-header`, `--bg-glass-neutral`, `--bg-badge-neutral`, `--accent-sage`, `--accent-sage-strong`, `--accent-sage-tint-50|10`, `--accent-sand-tint-20`, `--text-primary|body|strong|secondary|muted|placeholder|on-dark|disciplines|emphasis`, `--border-glass|glass-soft|sage-soft`, `--radius-card|field|step|button|menu|media|media-inset|pill`, motion `--dur-*`, `--ease-*`. Полный список — `site/src/styles/tokens.css`. Hex-цвета в коде не писать, если есть токен.
- Типографика — классы `.t-*` по имени стиля Figma: `Heading/H1` → `.t-heading-h1`, `Body/L Regular` → `.t-body-l-regular`, `Body/S Bold Italic` → `.t-body-s-bold-italic`, `Label/Section` → `.t-label-section`, `Display/Metric` → `.t-display-metric`. Пара desktop/mobile — один класс (плавно 390→1440). Если в макете у текста нет стиля — задать размер вручную.
- Стекло: `.glass-header|button|card|surface|rim` + `--glass-fill: var(--…)` — заливка как в Figma у этого элемента (UI_SPEC §3.2).
- `.container` — ширина контента 1340 + поля (16 / 32 / 50). Брейкпоинты: mobile < 768, tablet 768–1023, desktop ≥ 1024. Tablet по правилам `HANDOFF.md` §5.
- `.btn-accent` (Button / Accent), `.link-arrow` + `<span class="arrow">→</span>` (ховер-сдвиг), `.visually-hidden`.
- Стили компонентов — в `<style>` внутри `.astro` (scoped). Анимации — только `transform`/`opacity`, длительности — из токенов, reduced-motion учитывать.

## Figma (источник правды по виду)
- Доступ — figma-console MCP (Desktop Bridge подключён к файлу `OO6UNz1GxmAkNBEoUobhlv`).
- Структура узла: вставить код `tools/figma-dump.js` в `figma_execute`, поменяв `NODE_ID` и `DEPTH`. Выдаёт размеры, Auto Layout, заливки с переменными, тексты со стилями, imageHash картинок, ссылки прототипа.
- Эталон: `figma_capture_screenshot` (nodeId, scale ≤ 1 для desktop-экранов; для крупных — по секциям).
- Картинки: `imageHash` из Figma = SHA-1 файла → `tools/figma-image-map.json` (sha1 → путь в `assets/`). Нет в карте — выгрузить оригинал `figma_export_assets` (`imageHashes: [...]`, `images: "only"`, `outputDir: <repo>/assets/figma`) → файл `assets/figma/image-<12 символов хэша>.<ext>`, затем `python3 -I site/scripts/compress-assets.py --only figma/` и использовать `src="figma/image-….jpg"`. Кадрирование из Figma (CROP) — через `object-fit: cover` + `object-position`, исходник не резать. Иконки/векторы — `figma_export_assets` с `format: "SVG"` в `site/src/assets/icons/`.
- **Тексты — 1 в 1 из Figma** (не переписывать, не сокращать, цифры не менять). Instagram в видимом тексте — `Instagram*`.
- Не трогать файл Figma (только чтение). Не верстать «Refined — Mobile (390px) 2», «Карточки для авито», «Бэклог», фрейм `2050:2894`.

## Проверка (обязательно, сам исправляешь)
- Chrome DevTools MCP: открыть **свою** вкладку `new_page` (чужие вкладки не трогать и не закрывать), `emulate` с `viewport: "1440x900x1"` и `"390x844x2,mobile,touch"`, при необходимости 768 и 1024.
- Сравнить со скриншотом Figma того же экрана/секции; померить `evaluate_script` (getBoundingClientRect) ключевые размеры и отступы; расхождение > 2 px или визуальное отличие — исправить и проверить снова.
- Нет горизонтального скролла (`document.documentElement.scrollWidth === innerWidth`) на 390 / 768 / 1024 / 1440; нет ошибок в консоли (`list_console_messages`), нет 404 у ресурсов.
- Все интерактивы из UI_SPEC для своих блоков работают (клик, клавиатура, Esc, свайп эмуляцией где возможно); `:focus-visible` виден.
- Все ссылки ведут на существующие маршруты (`ROUTES`), внешние — `target="_blank" rel="noopener"`.
- Если Chrome DevTools MCP недоступен («browser is already running») — процессы Chrome **не убивать**; снимки через headless Chrome с собственным профилем: `"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --user-data-dir=/tmp/jr-chrome-<имя> --window-size=1440,3000 --screenshot=/tmp/<файл>.png <url>`.

## Итоговый отчёт исполнителя
Что сделано (файлы), что сверено и как (размеры/скриншоты), что не совпало с макетом и почему (спорные места — YELLOW, не решать самому), какие правки общих файлов нужны, открытые вопросы.
