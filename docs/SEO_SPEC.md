# SEO_SPEC — сайт-портфолио Юлии Резниченко

> Спецификация для этапа вёрстки и разработки. Редакция 2 от 2026-11-30.
> Источники: ТЗ `~/Downloads/seo_TZ.md`, `CLAUDE.md`, `history/PROJECT_MAP.md`, `PROGRESS.md`, `history/nav.md`, тексты экранов рабочего Figma-файла `OO6UNz1GxmAkNBEoUobhlv`, `assets/*/content.json`.
> Все цифры и формулировки взяты из макета. `{{…}}` — значения, которые подставляет разработчик или заказчик (сводная таблица — в 3.0 и разделе 9).

**Решения заказчика (2026-11-30):** домен без `www`. Старый сайт на `julierez.tilda.ws` не нужен, переносить с него ссылочный вес не требуется. Favicon — аватар из шапки. Юлия находится в Самаре и работает по всей России. Ссылки на соцсети будут на этапе разработки. В форме нужны поле «способ связи» и чекбокс согласия со ссылкой на `/privacy`.

**Границы SEO-доработки (из `CLAUDE.md`):** видимые тексты, цифры и фото остаются 1 в 1. Улучшения делаются через разметку: семантические теги, `alt`, мета-теги, JSON-LD, визуально скрытые уточнения у ссылок. Механика свайпов Мэтча сохраняется.

---

## 1. Архитектура URL (ЧПУ) и рендеринг

### 1.1. Стек и рендеринг

**Рекомендация: статическая генерация (SSG) — Astro** (`output: 'static'`). Альтернатива — Next.js со `output: 'export'`.

Почему так:
- В исходном HTML каждой страницы сразу есть `<title>`, мета-теги, OG, canonical, JSON-LD и весь текст. Яндекс рендерит JS хуже Google, поэтому для него это критично.
- Контент статичный. Сервер нужен только для приёма заявок формы (одна serverless-функция или маленький бэкенд в РФ, раздел 8).
- Лучшие значения Core Web Vitals: HTML с CDN, минимум JS.

Интерактив подключается «островами» (`client:visible` / `client:idle`), контент при этом лежит в HTML:

| Элемент | Требование к HTML без JS |
|---|---|
| Мэтч (desktop — веер; mobile — `Match / Mobile`, «таблетки») | Тексты «Скорее нет, если…» и «Скорее да, если…» полностью в DOM. Свайп, ✕/♥ и раскрытие — прогрессивное улучшение. Скрытое — CSS-классом, без подгрузки по тапу |
| «Форматы работы» (Closed/Open) | Описания в DOM: `<details>/<summary>` или `<button aria-expanded>` + `hidden="until-found"` |
| «Обо мне» → «Подробнее ↗» | Один URL `/about`. «Профессиональный путь», «Обучение», «Немного гордостей» в HTML сразу (`hidden="until-found"`), без fetch |
| Дропдаун «Кейсы» / аккордеон мобильного меню | 4 ссылки (Кейсы ключевые, AceCase B2B, AceCase B2C, HR-эксперт – ЛБ) — обычные `<a href>` внутри `<nav>` |
| Карусели | Все слайды — `<li>` в DOM. Прокрутка — CSS scroll-snap, JS только для стрелок и точек |
| Модалки практик | У проектов «Визуал» есть свои URL (1.2). Остальные — `<dialog>` без URL |
| Reels (видеопортфолио VK, 81 ролик) | Фасад: постер + ▶, iframe VK (`video_ext.php`) по клику. В HTML у каждой карточки — ссылка на ролик VK (`https://vkvideo.ru/clip-…`), данные — `assets/video-portfolio/videos.json` |

Проверка: с отключённым JS страница показывает все тексты, ссылки меню и изображения.

**Хостинг:** статика на CDN с узлами в РФ, HTTP/2 или HTTP/3, Brotli. Файлы с хэшем в имени — `Cache-Control: public, max-age=31536000, immutable`, HTML — `max-age=0, must-revalidate`.

### 1.2. Таблица URL

Правила: латиница, нижний регистр, дефисы, без слэша в конце, без расширений и ID.

| URL | Экран в Figma (desktop / mobile) | Индексация |
|---|---|---|
| `/` | Главная `2001:3` / `2029:2084` | index |
| `/services` | Чем могу помочь `2001:4` / `2029:2338` | index |
| `/approach` | Как я работаю `2001:5` / `2029:2512` | index |
| `/cases` | Кейсы ключевые `2004:84` / `2029:2764` | index |
| `/cases/acecase-b2b` | B2B `2001:9` / `2029:3325` | index |
| `/cases/acecase-b2c` | B2C `2001:10` / `2029:3516` | index |
| `/cases/personal-brand` | ЛБ (HR-эксперт) `2001:11` / `2029:3740` | index |
| `/about` | Обо мне: свёрнутая `2001:6` + развёрнутая `2001:8` — **одна страница** / `2029:2951` + `2029:3121` | index |
| `/practice/visual` | Визуал `2050:3343` / `2050:3633` | index |
| `/practice/visual/le-mondo-delif` | модалка `2050:3134` | index |
| `/practice/visual/web-designer` | модалка `2050:3168` | index |
| `/practice/visual/seller-wb` | модалка `2050:3204` | index |
| `/practice/visual/digital-agency` | модалка `2050:3240` | index |
| `/practice/visual/sneakers` | модалка `2050:3260` | index |
| `/practice/visual/glinka` | модалка `2050:3294` | index |
| `/practice/shoots` | Съемки `2060:4030` / `2060:5279` | index |
| `/practice/reels` | Reels `2060:4166` / `2060:5395` | index |
| `/practice/design` | Дизайн (Stories) `2060:5014` / `2060:5912` | index |
| `/practice/design/posts` | Дизайн (Посты) `2080:16844` / `2080:17113` | index |
| `/privacy` | в макете нет; тексты — `PRIVACY_POLICY.md` | index |
| `/practice` | отдельного экрана нет | 301 → `/approach#practice` |
| 404 | вариант B: desktop `2092:5282`, mobile `2092:5354` (раздел 1.5) | noindex, HTTP 404 |

Якоря (`id` у секций): `#form` на каждой странице (на него ведёт «Обсудить задачу»), `/#cases`, `/approach#practice`, `/about#career`, `/practice/shoots#shoots`, `/practice/shoots#product-photo`, `/practice/reels#events|expert|beauty|product|atmosphere|scripts`, `/privacy#consent`.

**Проекты «Визуал» — отдельные URL.** У каждого из 6 проектов есть уникальный текст («Клиент / Задачи / Что предпринято»).
- Клик по карточке открывает `<dialog>` и делает `history.pushState` на `/practice/visual/{slug}`. Закрытие возвращает `/practice/visual`.
- Прямой заход на URL проекта отдаёт страницу «Визуал» с открытым диалогом. H1 — название проекта, заголовок «Визуал» рендерится как `<p>`.
- Модалки «Съемки», Stories и «Посты» собственных URL не получают: текста в них почти нет.

**Вкладки «Stories / Посты»** — ссылки `<a href>` между `/practice/design` и `/practice/design/posts`, у активной — `aria-current="page"`.

**Старый сайт на Тильде.** Редиректы не нужны, но тексты «Визуала», «Съемок», Reels и Stories на Тильде дословно совпадают с новым сайтом. Чтобы старые страницы не конкурировали в выдаче как дубли:
- после запуска нового сайта снять Тильду с публикации (рекомендуется);
- либо закрыть от индексации: Тильда → Настройки сайта → SEO → «Запретить индексацию».

### 1.3. Canonical
- На каждой индексируемой странице — абсолютный самоканонический URL: `<link rel="canonical" href="https://julierez.ru/cases/acecase-b2b">`.
- Без GET-параметров (`utm_*`, `yclid`, `gclid`, `fbclid`), без `#` и без слэша в конце.
- У `/about` canonical один на оба состояния. У `/practice/visual/{slug}` — собственный.
- `og:url` совпадает с canonical.

### 1.4. Редиректы

Все перенаправления — **301**, одним прыжком:

| Откуда | Куда |
|---|---|
| `http://julierez.ru/*`, `http://www.julierez.ru/*` | `https://julierez.ru/*` |
| `https://www.julierez.ru/*` | `https://julierez.ru/*` |
| `/services/` (слэш в конце) | `/services` |
| `/Services` (верхний регистр) | `/services` (на уровне приложения или edge-функции CDN) |
| `/index.html`, `/services.html` | `/`, `/services` |
| `/practice` | `/approach#practice` |

После перехода на HTTPS включить HSTS: `Strict-Transport-Security: max-age=31536000; includeSubDomains`.

Условия редиректов проверяют `$request_uri`, то есть исходный запрос. При внутреннем переходе на `error_page` он не меняется. Если вместо этого переписывать `$uri` через `rewrite` на уровне `server`, то `/404.html` превратится в 301 на `/404`. Тогда несуществующий адрес ответит 200 вместо 404, и цепочка станет длиннее одного прыжка (исправлено 2026-12-17). Рабочий конфиг: [deploy/nginx/julierez.ru.conf](../deploy/nginx/julierez.ru.conf).

```nginx
map $request_uri $redirect_to {                      # один прыжок на любой случай
  default                                     "";
  ~^/api/                                     "";   # POST /api/... не редиректим
  ~^/index(?:\.html)?/*(?:\?|$)               "/";
  ~^/practice(?:\.html)?/*(?:\?|$)            "/approach#practice";
  ~^/(?<path>.+?)(?:\.html|/+)(?<qs>\?.*)?$   "/$path$qs";   # слэш в конце и .html
}
server {
  listen 80;  server_name julierez.ru www.julierez.ru;
  return 301 https://julierez.ru$request_uri;
}
server {
  listen 443 ssl; http2 on; server_name www.julierez.ru;
  return 301 https://julierez.ru$request_uri;
}
server {
  listen 443 ssl; http2 on; server_name julierez.ru;
  add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
  if ($redirect_to) { return 301 $redirect_to; }
  location = /     { try_files /index.html =404; }
  location = /404  { return 404; }                   # сама страница ошибки — тоже 404
  location /       { try_files $uri $uri.html =404; }
  error_page 404 /404.html;
}
```

`http2 on` есть в nginx с версии 1.25.1. В nginx 1.24 из Ubuntu 24.04 пишется `listen 443 ssl http2;`.

Для Astro: `trailingSlash: 'never'`, `build.format: 'file'`, `site: 'https://julierez.ru'`.

### 1.5. Страница 404
- Отдаёт настоящий **HTTP 404**: не 200 и не редирект на главную.
- `<meta name="robots" content="noindex">`, в sitemap не попадает. `<title>`: «Страница не найдена | Юлия Резниченко».
- Шапка и футер — общие. Ссылки на Главную и Кейсы обязательны, на остальные разделы — желательны.
- **Утверждён вариант B «Фото + навигация»** (2026-12-01). Варианты A и C удалены из макета.
  - Desktop: `2092:5282`, страница «Главная», секция «404».
  - Mobile: `2092:5354`, страница «Refined — Mobile (390px)», секция «404 (Mobile)».

| Элемент | Содержимое |
|---|---|
| H1 | Такой страницы нет |
| Текст | Похоже, ссылка устарела или в адресе опечатка. Но если вы здесь за кейсами, услугами или разговором о задаче — всё это на месте. |
| Ссылки-строки | Чем могу помочь → `/services` · Как я работаю → `/approach` · Ключевые кейсы → `/cases` · Обо мне → `/about` |
| Кнопка | «Обсудить задачу ↗» → `/#form` |
| Медиа | 4 кадра с котятами, сменяются по кругу каждые **2,5 с**; стеклянная плашка «404» поверх, слева снизу |

**Кадры.** Исходники — `assets/404/kitten-{1..4}.png`, 1672×941. Порядок фиксированный: 1 → 2 → 3 → 4 → 1.

| № | Файл | `alt` | `object-position` desktop / mobile |
|---|---|---|---|
| 1 | `kitten-1.png` | Котёнок в шарфе выглядывает из шкафа, надпись «Тут её нет…» | 18% 50% / 21% 50% |
| 2 | `kitten-2.png` | Котёнок рядом со стаканом фиолетового напитка, надпись «И здесь нет…» | 88% 50% / 90% 50% |
| 3 | `kitten-3.png` | Котёнок смотрит вверх, надпись «Пусто…» | 80% 50% / 70% 50% |
| 4 | `kitten-4.png` | Котёнок зажмурился, надпись «Никого…» | 92% 50% / 94% 50% |

**Почему кадр сдвинут по-разному.** Рамка фото уже, чем 16:9: на desktop ≈ 680×609, на mobile 358×280. Рукописные надписи стоят в кадрах в разных местах. Для каждого кадра `object-position` подобран так, чтобы надпись и мордочка котёнка не обрезались. В Figma так же настроена обрезка (CROP) в компонентах `404 / Kittens / Desktop` (`2132:19714`) и `404 / Kittens / Mobile` (`2132:19723`).

**Как работает анимация:**
- Все 4 `<img>` лежат стопкой в рамке с `aspect-ratio`. Видимый кадр — `opacity: 1`, переход — `opacity` 0,6 с ease-in-out (в прототипе Figma — Dissolve 600 мс, After delay 2500 мс).
- Таймер — `setInterval(2500)`. Пауза при `document.hidden`.
- `prefers-reduced-motion: reduce` — анимации нет, показывается кадр 1.
- Загрузка: кадр 1 — `loading="eager"`, кадры 2–4 подгружаются после `load`. Смена кадров начинается, когда загружены все четыре.
- Форматы и вес — как в 6.2: AVIF/WebP, до 120 КБ на кадр при ширине 1290.
- Плашка «404» — `<p aria-hidden="true">` поверх фото. Смысловой заголовок — H1.

### 1.6. Внутренняя перелинковка
- Шапка на всех страницах: Логотип → `/`, Услуги → `/services`, Подход → `/approach`, Кейсы → `/cases` (+ дропдаун на 3 кейса), Обо мне → `/about`, «Обсудить задачу» → `#form`.
- Кейсы: «Подробнее ↗» → кейс, «Другие кейсы ↗» → `/cases`. Практики: «03 / Практика» и «Другие практики» → `/practice/*`.
- Только `<a href>`, без `onclick`-навигации и `href="#"`.
- «Подробнее ↗» / «Посмотреть ↗» / «Подробнее →» получают визуально скрытое уточнение. Видимый текст не меняется:
  `<a href="/cases/acecase-b2b">Подробнее<span class="visually-hidden"> о кейсе AceCase B2B</span> <span aria-hidden="true">↗</span></a>`.
- Футер в макете без навигации (решение — не менять). Ссылка «Политика конфиденциальности» в футере — **YELLOW**; без неё `/privacy` доступна из формы на каждой странице.
- **Сноска о Meta в футере — на всех страницах**, под копирайтом: «*Instagram и Facebook принадлежат компании Meta Platforms Inc., деятельность которой признана экстремистской и запрещена на территории Российской Федерации.» В Figma это слой `Footer → Card → Legal → Footnote`, стили `Footnote/Regular` (13/18) и `Mobile/Footnote/Regular` (12/16), цвет `text/secondary`. В HTML — `<p class="footnote">` внутри `<footer>`.
- **Звёздочка после каждого упоминания Instagram в видимом тексте:** `Instagram*`. Сноска в футере их объясняет. В макете и в `assets/visual/content.json` звёздочки уже стоят. В `<title>`, description, OG и JSON-LD Instagram не упоминается — если появится, тоже со звёздочкой. В `sameAs` и URL звёздочка не нужна.

---

## 2. Семантика и мета-теги

### 2.1. Общие правила
- `<html lang="ru">`, `<meta charset="utf-8">`, `<meta name="viewport" content="width=device-width, initial-scale=1">`.
- **Title** — 50–65 символов, уникальный, ключ в начале, ` | Юлия Резниченко` в конце. У Главной имя стоит первым.
- **Description** — 130–160 символов, факты только из макета, в конце призыв к действию.
- **H1** — ровно один, совпадает с видимым заголовком. Уровни идут без пропусков.
- Плашки (`01 / РАЗОБРАТЬСЯ`, `03 / ПРАКТИКА`, `Клиент`, `404`) — `<p class="eyebrow">` или `<span>` внутри заголовка.
- Общие блоки: `<header><nav aria-label="Основное меню">`. Мэтч — `<section>` с H2 «Случится ли у нас мэтч?» и H3 «Скорее нет, если:» / «Скорее да, если:». Форма — `<section id="form">` с H2 «Что у вас здесь происходит?». `<footer>`: имя в нём — `<p>`, а не заголовок.
- Стрелки `↗` / `→` — `<span aria-hidden="true">`.

### 2.2. Таблица мета-тегов

Длины посчитаны скриптом (символы Unicode с пробелами).

| URL | Интенты / кластеры | Title (симв.) | Description (симв.) | H1 |
|---|---|---|---|---|
| `/` | брендовые: «юлия резниченко», «юлия резниченко маркетолог»; «маркетолог для бизнеса», «smm-стратег», «маркетолог для эксперта», «маркетолог самара» | Юлия Резниченко — маркетолог: SMM, контент, стратегия, аналитика (64) | Маркетолог Юлия Резниченко: исследование аудитории, позиционирование, стратегия, контент-система и внедрение. 119+ млн просмотров в кейсах. Обсудим задачу? (155) | см. 2.3 |
| `/services` | «консультация маркетолога», «аудит smm», «разработка smm-стратегии», «контент-стратегия заказать», «маркетинговое сопровождение проекта» | Аудит, SMM- и контент-стратегия, сопровождение \| Юлия Резниченко (64) | Консультация, аудит проекта, разработка стратегии, стратегия с сопровождением и управление проектом. Состав работ — после погружения в задачу. Обсудить проект. (159) | Чем могу помочь |
| `/approach` | «как работает маркетолог», «этапы разработки стратегии продвижения», «с чего начать продвижение бизнеса» | Как я работаю: сначала бизнес, потом контент \| Юлия Резниченко (62) | Начинаю не с контент-плана: бизнес → продукт → аудитория → конкуренты → задача, и только потом каналы. Смотрю на выручку, средний чек и KPI. О подходе. (151) | Как я работаю |
| `/cases` | «кейсы smm», «кейсы маркетолога», «портфолио smm-специалиста», «кейс продвижения бренда с нуля» | Кейсы маркетолога: B2B, B2C и личный бренд \| Юлия Резниченко (60) | Три бренда с нуля: AceCase B2B, AceCase B2C (119+ млн просмотров, ×200+ брендовых запросов) и личный бренд HR-эксперта (10,7 млн просмотров). Смотреть кейсы. (157) | Ключевые кейсы |
| `/cases/acecase-b2b` | «кейс b2b маркетинг», «продвижение b2b бренда с нуля», «контент для оптовых партнёров» | Кейс AceCase B2B: построение B2B-бренда с нуля \| Юлия Резниченко (64) | Как с нуля построить B2B-бренд аксессуаров: коммуникация с партнёрами, обучение, упаковка и процессы контент-отдела из пяти человек. Читать кейс AceCase B2B. (157) | Построение B2B-бренда с нуля — AceCase B2B |
| `/cases/acecase-b2c` | «кейс b2c продвижение», «кейс reels миллионы просмотров», «рост брендовых запросов кейс», «продвижение интернет-магазина соцсети» | Кейс AceCase B2C: 119,5 млн просмотров с нуля \| Юлия Резниченко (63) | B2C-бренд с нуля: 119,5 млн просмотров коротких видео за 7 месяцев, +98,2 тыс. подписчиков, ×200+ брендовых запросов, +30,4% к среднему чеку. Читать кейс. (154) | Построение коммерческого бренда с нуля — AceCase B2C |
| `/cases/personal-brand` | «кейс личный бренд эксперта», «продвижение hr эксперта», «reels для эксперта кейс» | Кейс: личный бренд HR-эксперта с нуля \| Юлия Резниченко (55) | Личный бренд HR-эксперта с нуля: 10,7 млн просмотров за 198 Reels, рост с 344 до ≈1 600 подписчиков, около 15 заявок в месяц и закрытые вакансии. Читать кейс. (158) | Построение личного бренда с нуля — HR-эксперт |
| `/about` | брендовые + «head of content», доверительные | Обо мне: путь от SMM до руководителя маркетинга \| Юлия Резниченко (65) | Путь от продаж и первых SMM-проектов до Head of Content и и. о. руководителя маркетинга AceCase. 1-е место в «Премии визуала» 2024. Узнать больше обо мне. (154) | Обо мне |
| `/practice/visual` | «визуал для инстаграм», «оформление ленты инстаграм», «визуал для селлера wb» | Визуал для соцсетей: оформление ленты — кейсы \| Юлия Резниченко (63) | Визуал ленты для бренда одежды, веб-дизайнера, селлера WB, digital-агентства, магазина кроссовок и гончарной мастерской: задачи, решения, до и после. (149) | Визуал |
| `/practice/visual/{slug}` | по нише проекта | `{Название проекта} — визуал ленты \| Юлия Резниченко` (пример: «Гончарная мастерская Глин'Ка — визуал ленты \| Юлия Резниченко», 61) | Шаблон «Визуал ленты для {клиента}: {пункты «Что предпринято»}. Кейс Юлии Резниченко.», обрезка по слову до 160. Пример (155): «Визуал ленты для бренда Le mondo d’Elif: позиционирование и стиль ленты, обработка архивных фото, подбор стоковых кадров, композиция. Кейс Юлии Резниченко.» | Название проекта |
| `/practice/shoots` | «предметная съемка для маркетплейса», «съемка для личного блога», «съемка портфолио визажиста» | Съемки и предметные фото для брендов \| Юлия Резниченко (54) | Съемки для портфолио визажиста и личного блога, предметные фото для гончарной мастерской Глин'Ка, магазина кроссовок и крема Cosworker. Смотреть работы. (152) | Съемки |
| `/practice/reels` | «reels для бизнеса», «товарные reels», «reels для бьюти-мастера» | Reels для бизнеса и экспертов: примеры \| Юлия Резниченко (56) | Видеопортфолио: 81 ролик — мероприятия, экспертные видео, тревел-контент, товарные, бьюти, атмосферные Reels, сценарии. Смотреть. (129) | Reels |
| `/practice/design` | «оформление сторис», «дизайн сторис для магазина», «оформление актуального инстаграм» | Дизайн Stories: оформление сторис — примеры \| Юлия Резниченко (61) | Оформление сторис и «Актуального» для AceCase, личного бренда HR-эксперта, магазина экошуб и магазина кроссовок: информативные, вовлекающие, товарные сторис. (157) | Дизайн |
| `/practice/design/posts` | «дизайн постов карусель», «оформление постов для эксперта», «дизайн постов telegram» | Дизайн постов и каруселей для соцсетей \| Юлия Резниченко (56) | Посты-карусели для личного бренда HR-эксперта и B2B-канала AceCase в Telegram: сетка публикаций, слайды и подписи. Смотреть примеры дизайна постов. (147) | Дизайн |
| `/privacy` | — | Политика обработки персональных данных \| Юлия Резниченко (56) | Как сайт Юлии Резниченко обрабатывает данные из формы обратной связи: какие данные собираются, зачем, где хранятся и как отозвать согласие. (139) | Политика обработки персональных данных |
| 404 | — | Страница не найдена \| Юлия Резниченко (37, noindex) | — | H1 «Такой страницы нет» (1.5) |

Кластеры запросов — гипотезы по контенту страниц. Перед релизом проверить их в Яндекс Вордстат и Google Keyword Planner, менять только Title и Description. Частотности не указаны намеренно: без выгрузки они были бы выдуманными. Гео-запросы («маркетолог самара») уместны только на Главной и в `/services`: работа ведётся по всей России, поэтому регион в Title не выносим.

### 2.3. Структура заголовков

Тексты в кавычках — как в макете.

**`/`** — H1 объединяет плашку автора и слоган, обе части видны:
`<h1><span class="author-badge">Юлия Резниченко, маркетолог</span> <span class="hero-title">Помогаю бизнесу, экспертам и мастерам понять, что делать с этим вашим маркетингом в SMM.</span></h1>`. «SMM · Контент · Стратегия · Аналитика» — `<p>`.
H2 «Я люблю пруфы, поэтому немного цифр:» (H3 «Коммерческий бренд», «Личный бренд»; цифры — `<dl>`) → H2 «Когда ко мне приходят:» (6 `<li>`) → H2 «Ключевые кейсы» (H3 «AceCase B2B», «AceCase B2C», «HR-эксперт – ЛБ») → Мэтч → Форма.

**`/services`** — H1 «Чем могу помочь» → H2 «Исследовать», «Придумать», «Собрать в систему», «Помочь внедрить» → H2 «Форматы работы» → H3 «01. Консультация» … «05. Управление проектом», «Нужна помощь с отдельной задачей?» → абзац про «снежинки» (`<p>`) → Мэтч → Форма.

**`/approach`** — H1 «Как я работаю» → H2 с плашкой внутри: `<h2><span class="eyebrow">01 / Разобраться</span> Начинаю не с контент-плана</h2>`. Далее «02 / Результат — Смотрю на бизнес-показатели», «03 / Практика — Понимаю производство контента изнутри.» (`id="practice"`, H3 «Визуал», «Съемки», «Reels», «Дизайн Stories, Постов»), «04 / Внедрение — Если нужно, проведу за ручку :)» → H2 «Ключевые кейсы» → Мэтч → Форма.

**`/cases`** — H1 «Ключевые кейсы» → H2 по кейсам → H2 «03 / Практика» (H3 — 4 практики) → Мэтч → Форма.

**`/about`** — H1 «Обо мне» → плашка «Для тех, кому это важно…» с `<button aria-controls="career">` → блок `id="career"`: H2 «Профессиональный путь», «Обучение», «Немного гордостей» → Мэтч → Форма.

**Кейсы** — H1 = лид + название, порядок как в макете (плашка-лид над заголовком):
`<h1><span class="case-lead">Построение B2B-бренда с нуля</span> <span class="case-title">AceCase B2B</span></h1>`. Период — `<p><time datetime="2024-09">Сентябрь 2024</time> – <time datetime="2026-09">Сентябрь 2026</time></p>`.
- **B2B:** H2 «Откуда начинали», «Моя роль», «Что построили» (H3 «B2B-коммуникацию бренда», «Источник лидогенерации», «Образовательное направление для партнёров», «Систему работы контент-отдела», «Визуальную систему и упаковку бренда»), «Что получилось», «Что этот кейс показывает обо мне», «Где проходила моя зона ответственности».
- **B2C:** H2 «Моя роль», «Сначала — система», «Развитие площадок», «119,5 млн просмотров», «+98,2 тыс. подписчиков», «Рост узнаваемости бренда», «Не только короткие видео», «От узнаваемости — к собственному каналу продаж» (CJM — `<figure>` + `<figcaption>CJM AceCase</figcaption>`), «Коммерческие результаты», «Что этот кейс показывает обо мне».
- **ЛБ:** H2 «С чего начали», «Моя роль», «От контента к результатам» (H3 «10,7 млн просмотров», «+365% к аудитории»), «Результат и визуал после совместной работы», «15 лидов ежемесячно» (eyebrow «Самое интересное :)»), «Аудитория сама запрашивала консультации», «HR-бренд привлекал сотрудников», «Рекламу мы тоже превращали в полноценный контент», «От рекламных интеграций — к UGC и телевизионным съёмкам», «Но не каждое коммерческое предложение доходило до реализации», «Почему это важно?», «Что этот кейс показывает обо мне». Подписи «Люди и команда / Атмосфера / Культура», «Рекламный Reels TenChat», «B2B-интеграция Yoliba» — `<figcaption>`.

**Практики:**
- `/practice/visual`: eyebrow «03 / ПРАКТИКА» → H1 «Визуал» → H2 по проектам («Бренд Le mondo d’Elif», «Веб-дизайнер», «Селлер, наставник WB», «Digital-агентство», «Магазин кроссовок», «Гончарная мастерская Глин'Ка») → H2 «Другие практики».
- `/practice/visual/{slug}`: H1 — название проекта, H2 «Клиент», «Задачи», «Что предпринято» (`<ul>`).
- `/practice/shoots`: H1 «Съемки». Якорных чипов нет (убраны по просьбе автора 2026-12-11; `id` `#shoots` / `#product-photo` у карточек остаются). Группы «Съемки» / «Предметные фото» — `<section>` с визуально скрытым H2 (видимую группировку не добавляем — **YELLOW**). H3 — карточки.
- `/practice/reels`: H1 «Reels» → H2 по категориям: «Мероприятия», «Экспертные видео», «Тревел-контент», «Товарные видео», «Бьюти-контент», «Атмосферные Reels», «Сценарии и креативное продюсирование»; заголовки карточек — H3.
- `/practice/design(/posts)`: H1 «Дизайн», подзаголовок «Сторитейлинги/Оформление сторис» — `<p>`. Stories: H2 по клиентам («AceCase 2024-2026», «Личный бренд HR-эксперт 2024-2026», «Риелтор по загородной недвижимости 2024», «Клиника превентивной медицины «Превентика» 2025», «Магазин экошуб Moscowfur 2023», «Магазин кроссовок MCROSS 2023»), H3 по рубрикам. Посты: H2 «Личный бренд Анастасия HR», «AceCase B2B».

### 2.4. Проверка текстов (выполнено 2026-11-30)

Через Desktop Bridge проверены все тексты на страницах «Главная», «Refined — Mobile (390px)» и «Design System». После правок смешанных алфавитов и опечаток — **0**.

| Было | Стало | Где (desktop + mobile) |
|---|---|---|
| «AceCase B2С» (C кириллическая) | «AceCase B2C» | заголовок кейса B2C |
| «Cъемки» (C латинская) | «Съемки» | 7 + 7 карточек практик |
| «В2В» (кириллица) | «B2B» | B2B → «Что этот кейс показывает обо мне» |
| «МCROSS» (М кириллическая) | «MCROSS» | Дизайн → клиент «Магазин кроссовок» |
| «Упаковалиа» | «Упаковала» | карточка ЛБ: Главная, Как я работаю, Кейсы |
| «Отразить отразить» | «Отразить» | Визуал → Веб-дизайнер, Селлер WB (модалки и вариант-сетка); также `assets/visual/content.json` |

Не тронуты: страница-дубль «Refined — Mobile (390px) 2» и `_Backup ЛБ`. Сырые выгрузки `assets/*/_raw` остаются копией Тильды 1:1.

**Остаются открытыми (цифры — RED, решает автор):**
- B2C: в заголовке «+98,2 тыс. подписчиков», в тексте «Суммарно — 98,4 тыс.»;
- B2C: период «Сентябрь 2025 – Сентябрь 2026», при этом Wordstat считается «с августа 2024», а у B2B период — «Сентябрь 2024».

Проверка для CI (сборка падает при совпадении): слово (последовательность `[A-Za-zА-Яа-яЁё0-9]`), в котором одновременно есть латиница и кириллица, либо токен `B2B`/`B2C`, набранный кириллицей.

---

## 3. Микроразметка Schema.org (JSON-LD)

Один `<script type="application/ld+json">` на страницу, внутри — `@graph`. Сущности связаны постоянными `@id`: `https://julierez.ru/#person`, `https://julierez.ru/#website`. Не заполненное к релизу поле удаляется, пустые значения не оставляем. Персональные данные клиентов (имя и аккаунт клиентки ЛБ) в разметку не выносим.

### 3.0. Места подстановки (TODO разработчика)

| Плейсхолдер | Что подставить | Где встречается |
|---|---|---|
| `{{DOMAIN}}` | **julierez.ru** (без `www`, без слэша; дано автором 2026-12-09) | все `@id`, `url`, `item`, `image`, canonical, OG, sitemap, robots |
| `{{EMAIL}}` | **julierez12@gmail.com** (дано автором 2026-12-09) | `Person.email`, `/privacy` |
| `{{INSTAGRAM_URL}}`, `{{TELEGRAM_URL}}`, `{{MESSENGER_URL}}` | **https://www.instagram.com/juliarez/**, **https://t.me/julierez**, **https://vk.com/julierez** (4-я иконка футера «Messenger» ведёт во ВКонтакте; дано автором 2026-12-09) | `Person.sameAs`, футер (`rel="me"`) |
| `{{PORTRAIT_FILE}}` | портрет из героя | `Person.image`, `og:image` Главной |
| `{{ABOUT_PHOTO_FILE}}` | фото из «Обо мне» | `ProfilePage` |
| `{{COVER_FILE}}` | фото шапки кейса | `Article.image`, OG кейса |
| `{{DATE_PUBLISHED_ISO}}` | дата публикации кейса (или запуска сайта), `2026-12-15` | `Article.datePublished` |
| `{{BUILD_DATE_ISO}}` | дата последнего изменения контента страницы | `dateModified`, `<lastmod>` |

### 3.1. Главная `/` — `WebSite` + `Person`

```json
{
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": "https://julierez.ru/#website",
      "url": "https://julierez.ru/",
      "name": "Юлия Резниченко — маркетолог",
      "inLanguage": "ru-RU",
      "publisher": { "@id": "https://julierez.ru/#person" }
    },
    {
      "@type": "Person",
      "@id": "https://julierez.ru/#person",
      "name": "Юлия Резниченко",
      "url": "https://julierez.ru/",
      "image": "https://julierez.ru/images/{{PORTRAIT_FILE}}.jpg",
      "jobTitle": "Маркетолог",
      "description": "Помогаю бизнесу, экспертам и мастерам понять, что делать с этим вашим маркетингом в SMM.",
      "knowsAbout": [
        "SMM", "Контент-маркетинг", "Стратегия продвижения", "Маркетинговая аналитика",
        "Позиционирование", "Контент-стратегия", "SMM-стратегия", "Веб-аналитика",
        "Юнит-экономика", "Воронки продаж", "Reels", "Визуал для соцсетей"
      ],
      "award": "1-е место в «Премии визуала», 2024",
      "homeLocation": {
        "@type": "Place",
        "address": { "@type": "PostalAddress", "addressLocality": "Самара", "addressCountry": "RU" }
      },
      "email": "mailto:julierez12@gmail.com",
      "sameAs": ["https://www.instagram.com/juliarez/", "https://t.me/julierez", "https://vk.com/julierez"]
    }
  ]
}
```

### 3.2. Обо мне `/about` — `ProfilePage` + `BreadcrumbList`

```json
{
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "ProfilePage",
      "@id": "https://julierez.ru/about#webpage",
      "url": "https://julierez.ru/about",
      "name": "Обо мне — Юлия Резниченко",
      "inLanguage": "ru-RU",
      "isPartOf": { "@id": "https://julierez.ru/#website" },
      "dateModified": "{{BUILD_DATE_ISO}}",
      "mainEntity": { "@id": "https://julierez.ru/#person" }
    },
    {
      "@type": "Person",
      "@id": "https://julierez.ru/#person",
      "name": "Юлия Резниченко",
      "jobTitle": "Маркетолог",
      "image": "https://julierez.ru/images/{{ABOUT_PHOTO_FILE}}.jpg",
      "award": "1-е место в «Премии визуала», 2024",
      "hasOccupation": {
        "@type": "Occupation",
        "name": "Маркетолог",
        "skills": "Стратегия, контент-маркетинг, SMM, аналитика, управление командой и подрядчиками, работа с бюджетами и KPI"
      },
      "hasCredential": [
        { "@type": "EducationalOccupationalCredential", "name": "«Основы интернет-маркетинга»", "recognizedBy": { "@type": "Organization", "name": "Нетология" } },
        { "@type": "EducationalOccupationalCredential", "name": "«Личный бренд как бизнес-система»", "recognizedBy": { "@type": "Organization", "name": "IZNUTRI EDUCATION" } },
        { "@type": "EducationalOccupationalCredential", "name": "«SMM нового поколения»", "recognizedBy": { "@type": "Organization", "name": "IZNUTRI EDUCATION" } },
        { "@type": "EducationalOccupationalCredential", "name": "«Контент-креатор»", "recognizedBy": { "@type": "Organization", "name": "Академия визуала Карины Каспарянц" } },
        { "@type": "EducationalOccupationalCredential", "name": "Reels", "recognizedBy": { "@type": "Organization", "name": "Licasunny" } },
        { "@type": "EducationalOccupationalCredential", "name": "SMM", "recognizedBy": { "@type": "Organization", "name": "GordiSchool" } }
      ]
    },
    {
      "@type": "BreadcrumbList",
      "itemListElement": [
        { "@type": "ListItem", "position": 1, "name": "Главная", "item": "https://julierez.ru/" },
        { "@type": "ListItem", "position": 2, "name": "Обо мне", "item": "https://julierez.ru/about" }
      ]
    }
  ]
}
```

### 3.3. Услуги `/services` — `Service` + `OfferCatalog`

Цены в макете не указаны, поэтому `price` нет.

```json
{
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Service",
      "@id": "https://julierez.ru/services#service",
      "name": "Маркетинговая стратегия, SMM и контент",
      "serviceType": ["Исследовать", "Придумать", "Собрать в систему", "Помочь внедрить"],
      "provider": { "@id": "https://julierez.ru/#person" },
      "url": "https://julierez.ru/services",
      "areaServed": { "@type": "Country", "name": "Россия" },
      "availableChannel": { "@type": "ServiceChannel", "serviceUrl": "https://julierez.ru/services#form" },
      "hasOfferCatalog": {
        "@type": "OfferCatalog",
        "name": "Форматы работы",
        "itemListElement": [
          { "@type": "Offer", "itemOffered": { "@type": "Service", "name": "Консультация" } },
          { "@type": "Offer", "itemOffered": { "@type": "Service", "name": "Аудит проекта" } },
          { "@type": "Offer", "itemOffered": { "@type": "Service", "name": "Разработка стратегии" } },
          { "@type": "Offer", "itemOffered": { "@type": "Service", "name": "Стратегия + сопровождение" } },
          { "@type": "Offer", "itemOffered": { "@type": "Service", "name": "Управление проектом" } }
        ]
      }
    },
    {
      "@type": "BreadcrumbList",
      "itemListElement": [
        { "@type": "ListItem", "position": 1, "name": "Главная", "item": "https://julierez.ru/" },
        { "@type": "ListItem", "position": 2, "name": "Чем могу помочь", "item": "https://julierez.ru/services" }
      ]
    }
  ]
}
```

### 3.4. Кейсы — `Article` (пример B2B)

```json
{
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Article",
      "@id": "https://julierez.ru/cases/acecase-b2b#article",
      "mainEntityOfPage": "https://julierez.ru/cases/acecase-b2b",
      "headline": "AceCase B2B: построение B2B-бренда с нуля",
      "description": "Как с нуля построить B2B-бренд аксессуаров: коммуникация с партнёрами, обучение, упаковка и процессы контент-отдела из пяти человек.",
      "image": ["https://julierez.ru/images/cases/acecase-b2b/{{COVER_FILE}}.jpg"],
      "author": { "@id": "https://julierez.ru/#person" },
      "publisher": { "@id": "https://julierez.ru/#person" },
      "datePublished": "{{DATE_PUBLISHED_ISO}}",
      "dateModified": "{{BUILD_DATE_ISO}}",
      "inLanguage": "ru-RU",
      "temporalCoverage": "2024-09/2026-09",
      "about": { "@type": "Brand", "name": "AceCase", "description": "Российский бренд премиальных аксессуаров для смартфонов" },
      "keywords": "B2B-маркетинг, контент-маркетинг, B2B-коммуникация, упаковка бренда, контент-отдел"
    },
    {
      "@type": "BreadcrumbList",
      "itemListElement": [
        { "@type": "ListItem", "position": 1, "name": "Главная", "item": "https://julierez.ru/" },
        { "@type": "ListItem", "position": 2, "name": "Кейсы", "item": "https://julierez.ru/cases" },
        { "@type": "ListItem", "position": 3, "name": "AceCase B2B", "item": "https://julierez.ru/cases/acecase-b2b" }
      ]
    }
  ]
}
```

| Поле | AceCase B2C | Личный бренд |
|---|---|---|
| `headline` | AceCase B2C: построение коммерческого бренда с нуля | HR-эксперт: построение личного бренда с нуля |
| `temporalCoverage` | `2025-09/2026-09` (**ждём подтверждения года**, 2.4) | `2024-09/2026-03` |
| `about` | `Brand` AceCase | `{"@type":"Thing","name":"Личный бренд HR-эксперта"}` |
| `keywords` | B2C-маркетинг, короткие видео, Reels, интернет-магазин, средний чек, Wordstat | личный бренд, Reels, HR-бренд, контент-стратегия, рекламные интеграции |

Коммерческие цифры B2B в разметку не выносим: «Точные коммерческие показатели под NDA».

Хаб `/cases` — `CollectionPage` с `mainEntity: ItemList` из трёх кейсов (`url` и `name` = H1 кейса) + `BreadcrumbList`.

### 3.5. Практики — `CollectionPage` + `CreativeWork`

Страницы разделов (`/practice/visual`, `/shoots`, `/reels`, `/design`, `/design/posts`):

```json
{
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "CollectionPage",
      "@id": "https://julierez.ru/practice/visual#webpage",
      "url": "https://julierez.ru/practice/visual",
      "name": "Визуал",
      "isPartOf": { "@id": "https://julierez.ru/#website" },
      "author": { "@id": "https://julierez.ru/#person" },
      "hasPart": [
        { "@type": "CreativeWork", "name": "Бренд Le mondo d’Elif", "url": "https://julierez.ru/practice/visual/le-mondo-delif" },
        { "@type": "CreativeWork", "name": "Веб-дизайнер", "url": "https://julierez.ru/practice/visual/web-designer" },
        { "@type": "CreativeWork", "name": "Селлер, наставник WB", "url": "https://julierez.ru/practice/visual/seller-wb" },
        { "@type": "CreativeWork", "name": "Digital-агентство", "url": "https://julierez.ru/practice/visual/digital-agency" },
        { "@type": "CreativeWork", "name": "Магазин кроссовок", "url": "https://julierez.ru/practice/visual/sneakers" },
        { "@type": "CreativeWork", "name": "Гончарная мастерская Глин'Ка", "url": "https://julierez.ru/practice/visual/glinka" }
      ]
    },
    {
      "@type": "BreadcrumbList",
      "itemListElement": [
        { "@type": "ListItem", "position": 1, "name": "Главная", "item": "https://julierez.ru/" },
        { "@type": "ListItem", "position": 2, "name": "Как я работаю", "item": "https://julierez.ru/approach" },
        { "@type": "ListItem", "position": 3, "name": "Визуал", "item": "https://julierez.ru/practice/visual" }
      ]
    }
  ]
}
```

В `hasPart` для остальных разделов — карточки страницы: проекты «Съемок» (`url` с якорем), разделы Reels, клиенты Stories и «Постов».

Страница проекта `/practice/visual/{slug}` — `CreativeWork`:

```json
{
  "@context": "https://schema.org",
  "@type": "CreativeWork",
  "@id": "https://julierez.ru/practice/visual/le-mondo-delif#work",
  "name": "Бренд Le mondo d’Elif",
  "genre": "Визуал ленты в соцсетях",
  "creator": { "@id": "https://julierez.ru/#person" },
  "description": "Собрать органичную стильную ленту для постов и будущих обложек для Reels в едином стиле из уже имеющихся материалов клиента, а также подобрать кадры из стока.",
  "image": [
    "https://julierez.ru/images/visual/le-mondo-delif/01.jpg",
    "https://julierez.ru/images/visual/le-mondo-delif/02.jpg"
  ],
  "isPartOf": { "@id": "https://julierez.ru/practice/visual#webpage" }
}
```

`description` — первые 1–2 предложения поля «Задачи» из `assets/visual/content.json`, без изменений.

Reels (VK): `VideoObject` с `name` (заголовок карточки), `description` (для раздела 06 — текст VK), `thumbnailUrl` (постер `assets/video-portfolio/posters/NN.jpg`), `embedUrl` (Embed URL из Excel), `duration` (ISO 8601 из длительности), `uploadDate` — год автора из `videos.json` → `year` в формате `YYYY-01-01` только если автор подтвердит, иначе разметку не добавляем.

### 3.6. `BreadcrumbList` для всех внутренних страниц

| URL | Цепочка (`name`) |
|---|---|
| `/services`, `/approach`, `/cases`, `/about`, `/privacy` | Главная → {Чем могу помочь / Как я работаю / Кейсы / Обо мне / Политика обработки персональных данных} |
| `/cases/*` | Главная → Кейсы → {AceCase B2B / AceCase B2C / HR-эксперт} |
| `/practice/*` | Главная → Как я работаю → {Визуал / Съемки / Reels / Дизайн} |
| `/practice/visual/{slug}` | Главная → Как я работаю → Визуал → {Название проекта} |
| `/practice/design/posts` | Главная → Как я работаю → Дизайн → Посты |

Визуальных «крошек» в макете нет; `BreadcrumbList` в JSON-LD допустим и без них. Видимые крошки — **YELLOW**.

### 3.7. Чего не размечаем
`FAQPage` из Мэтча (это механика, P1). `Review`/`AggregateRating` (отзывов в макете нет). `LocalBusiness` (нет офиса). `Organization` для самой Юлии (это личный бренд — `Person`).

---

## 4. Open Graph и соцсети (Telegram, VK, WhatsApp)

### 4.1. Шаблон

```html
<meta property="og:type" content="website">          <!-- см. 4.2 -->
<meta property="og:site_name" content="Юлия Резниченко">
<meta property="og:locale" content="ru_RU">
<meta property="og:url" content="https://julierez.ru/cases/acecase-b2b">
<meta property="og:title" content="Кейс AceCase B2B: построение B2B-бренда с нуля">
<meta property="og:description" content="Как с нуля построить B2B-бренд аксессуаров: коммуникация с партнёрами, обучение, упаковка и процессы контент-отдела из пяти человек.">
<meta property="og:image" content="https://julierez.ru/og/cases-acecase-b2b.jpg">
<meta property="og:image:secure_url" content="https://julierez.ru/og/cases-acecase-b2b.jpg">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Упаковка AceCase, разработанная по ТЗ Юлии Резниченко">

<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="Кейс AceCase B2B: построение B2B-бренда с нуля">
<meta name="twitter:description" content="…">
<meta name="twitter:image" content="https://julierez.ru/og/cases-acecase-b2b.jpg">
<meta name="twitter:image:alt" content="…">
```

- `og:title` = Title без ` | Юлия Резниченко` (имя уже в `og:site_name`). `og:description` = Description.
- **Изображение:** 1200×630 (1.91:1), JPEG (Telegram и VK не всегда понимают WebP и AVIF), абсолютный HTTPS-URL, отдаётся без редиректов и авторизации.
  - Вес: до 300 КБ — для WhatsApp это критично, тяжёлые картинки он не показывает; Telegram принимает до 5 МБ.
  - Безопасная зона — центральный квадрат 630×630: WhatsApp и Telegram в узких превью режут до квадрата, лицо и главный объект должны оставаться внутри.
- Для `/about` (`og:type=profile`): `profile:first_name` «Юлия», `profile:last_name` «Резниченко».
- Для кейсов (`og:type=article`): `article:author` = `https://julierez.ru/about`, `article:published_time` = `{{DATE_PUBLISHED_ISO}}`.

### 4.2. `og:type` и обложки по страницам

Только кадрирование существующих фото (GREEN). Обложка с наложенным текстом или стеклом — новая графика (**YELLOW**). Генерация изображений — **RED**.

| Страница | `og:type` | Кадр для `og:image` |
|---|---|---|
| `/` | website | портрет из героя Главной (лицо в центральном квадрате) |
| `/services`, `/approach` | website | тот же портрет или фото из блока «Чем могу помочь» |
| `/about` | profile | фото из «Обо мне» |
| `/cases` | website | фото шапки кейса B2C (коллаж — YELLOW) |
| `/cases/acecase-b2b` | article | фото шапки кейса B2B / новая коллекция коробок |
| `/cases/acecase-b2c` | article | фото шапки кейса B2C |
| `/cases/personal-brand` | article | фото шапки кейса ЛБ |
| `/practice/visual`, `/practice/visual/{slug}` | website / article | `assets/visual/{slug}/cover.*` |
| `/practice/shoots` | website | первое фото «Съемка для портфолио визажиста» |
| `/practice/reels` | website | постер первого ролика раздела «Мероприятия» (`posters/`) |
| `/practice/design(/posts)` | website | первая сторис / первый слайд поста AceCase |
| `/privacy`, 404 | website | портрет из героя |

---

## 5. Служебные файлы: `robots.txt`, `sitemap.xml`, favicon, манифест

### 5.1. `robots.txt`

```
User-agent: *
Disallow: /api/
Disallow: /*?*utm_
Disallow: /*?*yclid=
Disallow: /*?*gclid=
Allow: /

User-agent: Yandex
Disallow: /api/
Clean-param: utm_source&utm_medium&utm_campaign&utm_content&utm_term&yclid&gclid&fbclid&from

Sitemap: https://julierez.ru/sitemap.xml
```

CSS, JS, шрифты и изображения не закрываем. Тестовый стенд закрываем HTTP Basic Auth плюс `X-Robots-Tag: noindex, nofollow`: одного `robots.txt` недостаточно.

### 5.2. `sitemap.xml`

Генерируется при сборке (`@astrojs/sitemap` с функцией `serialize`). В sitemap попадают только канонические индексируемые URL. `lastmod` — дата изменения контента страницы (из git), не дата сборки. `priority` и `changefreq` заданы по ТЗ: Google их игнорирует, Яндекс учитывает как подсказку.

| URL | `priority` | `changefreq` |
|---|---|---|
| `/` | 1.0 | monthly |
| `/services` | 0.9 | monthly |
| `/cases` | 0.9 | monthly |
| `/cases/acecase-b2b`, `/cases/acecase-b2c`, `/cases/personal-brand` | 0.8 | monthly |
| `/approach`, `/about` | 0.7 | monthly |
| `/practice/visual`, `/practice/shoots`, `/practice/reels`, `/practice/design`, `/practice/design/posts` | 0.6 | monthly |
| `/practice/visual/{slug}` ×6 | 0.5 | yearly |
| `/privacy` | 0.2 | yearly |

```xml
<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
  <url>
    <loc>https://julierez.ru/cases/acecase-b2c</loc>
    <lastmod>{{BUILD_DATE_ISO}}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.8</priority>
    <image:image><image:loc>https://julierez.ru/images/cases/acecase-b2c/{{COVER_FILE}}.jpg</image:loc></image:image>
  </url>
  <!-- … всего 20 URL -->
</urlset>
```

Ускорение индексации: **IndexNow** (Яндекс, Bing) после каждого деплоя — список изменённых URL.

### 5.3. Favicon и иконки — из аватара в шапке (`Logo / Avatar`)

Источник — аватар из `Header / Liquid Glass`. Для иконки вкладки берём квадрат со скруглениями в пропорции 12/53, как в шапке. Фото не ретушируем и не перерисовываем.

| Файл | Размер | Как сделать |
|---|---|---|
| `favicon.ico` | 16, 32, 48 (мультиразмер) | скруглённый квадрат на прозрачном фоне |
| `icon.svg` | вектор | `<svg viewBox="0 0 64 64">` с маской скруглённого квадрата и `<image href="data:image/webp;base64,…">` 64×64 (≤ 8 КБ). Без векторизации фото |
| `favicon-120.png` | 120×120 | для выдачи Яндекса, скруглённый квадрат на прозрачном фоне |
| `apple-touch-icon.png` | 180×180 | **без прозрачности** (iOS заливает прозрачное чёрным): аватар на фоне `#F5F5F7`, поля 12 px |
| `icon-192.png`, `icon-512.png` | 192, 512 | круг на прозрачном фоне |
| `icon-512-maskable.png` | 512×512 | аватар в безопасной зоне (круг Ø 410) на фоне акцента `#CED9B5` |

На 16×16 фото становится неразличимым. Это осознанный выбор заказчика; проверить читаемость во вкладке и в выдаче Яндекса.

```html
<link rel="icon" href="/favicon.ico?v=2" sizes="16x16 32x32 48x48">
<link rel="icon" href="/icon.svg?v=2" type="image/svg+xml">
<link rel="icon" href="/favicon-120.png?v=2" type="image/png" sizes="120x120">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<meta name="theme-color" content="#F5F5F7">
<meta name="color-scheme" content="light">
```

### 5.4. `site.webmanifest`

```json
{
  "name": "Юлия Резниченко — маркетолог",
  "short_name": "Ю. Резниченко",
  "description": "SMM · Контент · Стратегия · Аналитика",
  "lang": "ru",
  "start_url": "/",
  "scope": "/",
  "display": "browser",
  "background_color": "#F5F5F7",
  "theme_color": "#F5F5F7",
  "icons": [
    { "src": "/icon-192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "/icon-512.png", "sizes": "512x512", "type": "image/png" },
    { "src": "/icon-512-maskable.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
  ]
}
```

- `theme-color` и `theme_color` = `#F5F5F7` (токен `bg/page`): адресная строка сливается со страницей.
- Акцент `#CED9B5` (`accent/sage`) — фон maskable-иконки. В `theme-color` его не ставим, потому что он красит интерфейс браузера не в тон страницы.
- Тёмной темы в макете нет, поэтому `color-scheme: light`.

---

## 6. Изображения и Core Web Vitals

Цели (75-й перцентиль, mobile): **LCP ≤ 2,5 с, INP ≤ 200 мс, CLS ≤ 0,1**. Lighthouse Mobile: Performance ≥ 90, SEO = 100, Accessibility ≥ 95.

### 6.1. `alt` и `title`
1. `alt` описывает, что изображено и зачем на странице. Источники — подпись в макете, имя слоя `Photo / …`, контекст блока. Факты — только из текста страницы.
2. До 125 символов, без «фото» или «картинка» в начале.
3. Скриншоты с цифрами: в `alt` — цифра и её смысл, как в тексте кейса.
4. Подписи из макета — в `<figcaption>`; `alt` дополняет их, а не повторяет.
5. Декор (стеклянные подложки, «+», «?», стрелки подсказок) — `alt=""` + `aria-hidden="true"` или CSS-фон.
6. Галереи — шаблон `{Проект}: {тип}, {N} из {M}`. Подписи «До / После / Итог», нарисованные на картинках «Визуала», дублируются в `alt`.
7. `title` у изображений **не ставим**: поисковики его почти не учитывают, а подсказка мешает на стеклянных карточках. Допустимое исключение — `title` у `<iframe>` плеера VK (требование доступности): «{Заголовок карточки} — видео».

| Где | `alt` |
|---|---|
| Главная → герой | Юлия Резниченко, маркетолог |
| B2B → упаковка | Первые коробки AceCase до моей работы / Коллекция упаковки AceCase, которую разрабатывала дизайнер по моему ТЗ |
| B2C → статистика | Статистика коротких видео AceCase: 119,5 млн просмотров |
| B2C → Wordstat | Wordstat: брендовые запросы AceCase выросли примерно с 20 в августе 2024 до 4 208 в августе 2026 |
| B2C → CJM | CJM AceCase: путь покупателя от первого знакомства с брендом до заказа |
| ЛБ → «Аккаунт ДО» | Instagram* HR-эксперта до начала совместной работы: 344 подписчика |
| ЛБ → запросы | Сообщение подписчицы с запросом на консультацию, скриншот {N} из {M} |
| ЛБ → TenChat | Постер рекламного Reels для TenChat в формате юмористического выпуска новостей |
| Визуал → слайд | Бренд Le mondo d’Elif: лента до и после, слайд 1 из 2 |
| Съемки → Cosworker | Предметная съемка: увлажняющий крем Cosworker, фото 3 из 9 |
| Дизайн → сторис | Сторис магазина кроссовок, рубрика «Товарные», {N} из {M} |
| Форма → фото | Юлия Резниченко у терминала |

### 6.2. Форматы и размеры
- `<picture>`: **AVIF → WebP → JPEG**. `srcset` 320 / 640 / 960 / 1290 / 1920 (не больше оригинала) + точный `sizes`. Пайплайн — `astro:assets` или `sharp` по исходникам из `assets/`.
- Качество: AVIF q≈50, WebP q≈75, JPEG q≈80 (mozjpeg). Скриншоты с мелкими цифрами — выше; проверять читаемость на 390 px.
- Бюджет: LCP-изображение ≤ 150 КБ (AVIF), превью в каруселях ≤ 60 КБ.

### 6.3. Защита от CLS (стеклянные карточки)
- У каждого `<img>` есть `width` и `height`, у рамки фото — CSS `aspect-ratio`.
- Стеклянные карточки поверх фото (герой, «Цифры», Overlay в кейсах, Мэтч, плашка «404») — `position: absolute` в контейнере с заданным `aspect-ratio`.
- Слайды каруселей — фиксированный `aspect-ratio`: 9:16 у Reels и сторис, 4:5 у постов, по пропорции картинки у «Визуала».
- Inter — self-hosted `woff2` (`cyrillic` + `latin`), `font-display: swap`, метрики fallback (`size-adjust`, `ascent-override`). Preload — только Regular и Bold.
- Анимации — `transform` и `opacity`, не `height` и `top`. Шапка `position: fixed` с зарезервированным отступом.

### 6.4. Загрузка
- **Первый экран** (одно изображение на страницу: фото героя, шапка кейса, первая обложка практики): `loading="eager"`, `fetchpriority="high"`, `decoding="async"` + `<link rel="preload" as="image" imagesrcset imagesizes>`.
- **Остальное:** `loading="lazy"`, `decoding="async"`. Изображения в закрытых `<dialog>` грузятся при открытии.
- Видео VK — фасад (постер + Play), iframe `vk.com/video_ext.php` создаётся по клику, `loading="lazy"`; одновременно играет один ролик (TenChat и Yoliba в кейсе ЛБ — так же).
- JS на странице без интерактива ≤ 30 КБ gzip, тяжёлых слайдер-библиотек нет.

### 6.5. Liquid Glass
- `backdrop-filter: blur(22px)` только у шапки и там, где под стеклом реально есть фото. На mobile меньше радиус размытия и меньше одновременно видимых слоёв. `backdrop-filter` не анимируем.
- Фолбэк без `backdrop-filter`: заливка элемента та же, что в Figma (решение автора 2026-12-09, `UI_SPEC.md` §3.2). Для `prefers-reduced-transparency: reduce` — непрозрачный фон.
- Контраст текста на стекле ≥ 4,5:1.

### 6.6. Подготовка и сжатие изображений — обязательный шаг (решение автора 2026-12-09)

Два этапа. Исходники из `assets/` и Figma не перезаписываются — сжатые файлы кладутся отдельно.

**Этап А — базовое сжатие исходников (до вёрстки).** Средство выбирает автор, допустимы два варианта, внешние сервисы не используются:
1. Плагин Figma **TinyImage Compressor** — при выгрузке из макета: JPG/WebP, качество 80–85, масштаб 2× от размера в макете.
2. **Нативные средства macOS** (`sips`, без установки программ и без отправки файлов наружу): уменьшить длинную сторону до 2× от максимального размера показа (обычно ≤ 2560 px для полноэкранных фото, ≤ 1600 px для карточек), JPEG качество 82–85, PNG-скриншоты с мелким текстом — оставить PNG или JPEG 90.
- Результат — папка `assets-optimized/` с той же структурой, что `assets/`. Контроль: сравнить 5–10 картинок (портрет, скриншоты с цифрами, тёмные кадры сторис) рядом с оригиналом на 100 % — артефактов быть не должно.

**Статус этапа А (2026-12-09): выполнен.** Средство — `sips` (вариант 2), скрипт `site/scripts/compress-assets.py` (повторный запуск: `python3 -I site/scripts/compress-assets.py`). Результат: 814 файлов, 333,4 → 231,5 МБ; длинная сторона ≤ 2560 (визуал, съёмки, 404, фон CTA) / ≤ 1600 (сторис, посты, Reels, постеры); JPEG q84 — фото, q90 — макеты с текстом (визуал, сторис, посты); PNG/WebP — свой формат; имена файлов те же. Если пересжатие тяжелее исходника — берётся исходник (158 уже компактных экспортов Instagram превышают лимит стороны ≤ 20 %). Исходники не менялись (SHA-256 всех 814 файлов сверены до и после, `git status assets` чист). Сверка 8 образцов с эталоном без потерь: отличия ≤ 0,02 % пикселей, артефактов нет. Отчёт по каждому файлу — `assets-optimized/_report.csv`.

**Этап Б — автоматическая оптимизация при сборке сайта.** Источник — `assets-optimized/` (или `assets/`), выход — то, что уходит на сервер:
- Генерация форматов AVIF → WebP → JPEG и ширин 320 / 640 / 960 / 1290 / 1920 (не больше оригинала) — `sharp` (Node) напрямую или через `astro:assets` / `@11ty/eleventy-img`, в зависимости от выбранного стека.
- Разметка `<picture>` + `srcset` + точный `sizes`, `width`/`height` для защиты от CLS (6.3), `loading`/`fetchpriority` по 6.4.
- Качество «без видимой потери»: AVIF q≈50–55, WebP q≈75–80, JPEG mozjpeg q≈80; скриншоты с цифрами — +10 к качеству. Метаданные EXIF удаляются, цветовой профиль приводится к sRGB.
- Кэш результатов сборки (не пересжимать неизменённые файлы), имена с хэшем, `Cache-Control: public, max-age=31536000, immutable`.
- Бюджеты (6.2): LCP-изображение ≤ 150 КБ, превью каруселей ≤ 60 КБ; сборка выводит предупреждение при превышении.
- Постеры видео (`assets/video-portfolio/posters/`) проходят тот же конвейер.

---

## 7. Чек-лист разработчика перед релизом

- [ ] Изображения прошли оба этапа 6.6 (базовое сжатие исходников + оптимизация при сборке), бюджеты 6.2 соблюдены, контрольные картинки сверены с оригиналом.

### 7.1. Контент и разметка
- [ ] CI-проверка смешанных алфавитов (2.4) проходит.
- [ ] Ровно один `<h1>`: `curl -s https://julierez.ru/cases/acecase-b2b | grep -o '<h1' | wc -l` → `1`.
- [ ] Title и Description совпадают с 2.2. Сборка падает на дублях и при длинах вне 50–65 / 130–160 (кроме 404).
- [ ] С отключённым JS видны все тексты (Мэтч, «Форматы работы», «Проф путь»), меню, дропдаун «Кейсы», изображения.
- [ ] У всех `<img>` есть `alt` (у декора — пустой), `width` и `height`.
- [ ] Каждое «Instagram» в видимом тексте — со звёздочкой; сноска о Meta есть в футере на всех страницах, включая 404 и `/privacy`.
- [ ] В JSON-LD, OG и футере не осталось `{{…}}`. Ссылки соцсетей — с `rel="me"` и `aria-label`.
- [ ] Форма соответствует разделу 8. `/privacy` опубликована.

### 7.2. Сервер
- [ ] `curl -sI http://julierez.ru/services` → `301` на `https://julierez.ru/services`. `https://www.julierez.ru/` → `301` на `https://julierez.ru/`. `/services/` → `301` на `/services`. Цепочек нет.
- [ ] `curl -sI https://julierez.ru/no-such-page` → `404`, страница — вариант B, кадры с котятами сменяются (1.5).
- [ ] `robots.txt` и `sitemap.xml` → 200. В sitemap только канонические URL, все отвечают 200.
- [ ] На проде нет `noindex`; на стенде есть `noindex` и Basic Auth.
- [ ] Тильда снята с публикации или закрыта от индексации.

### 7.3. Микроразметка
- [ ] **Google Rich Results Test** (search.google.com/test/rich-results): Главная, `/about` (ProfilePage), кейс (Article + Breadcrumb), `/services`, `/practice/visual/{slug}` — ошибок 0.
- [ ] **Schema Markup Validator** (validator.schema.org) — те же страницы.
- [ ] **Валидатор микроразметки Яндекса** (webmaster.yandex.ru/tools/microtest/) — JSON-LD распознан.

### 7.4. Яндекс Вебмастер
- [ ] Добавить `https://julierez.ru`, подтвердить права (мета-тег или DNS TXT).
- [ ] Главное зеркало — HTTPS без `www`; проверить, что `www` и `http` склеены (Индексирование → Переезд сайта).
- [ ] Индексирование → Файлы Sitemap: добавить `sitemap.xml`.
- [ ] Инструменты → Проверка ответа сервера: главная, кейс, практика, несуществующий URL (404).
- [ ] Инструменты → Анализ robots.txt: `Clean-param` принят.
- [ ] Индексирование → Переобход страниц: 20 URL; настроить IndexNow.
- [ ] Представление в поиске → Региональность: Самара как местонахождение; работа по всей России — в описании и `Service.areaServed`.
- [ ] Через 1–2 недели: «Страницы в поиске», «Диагностика», favicon в выдаче.
- [ ] Яндекс Метрика: цель на успешную отправку формы. Баннер cookies, если Метрика включена (см. `PRIVACY_POLICY.md`).

### 7.5. Google Search Console
- [ ] Ресурс «Домен» (DNS).
- [ ] Отправить sitemap. «Проверка URL» для Главной и кейсов: в отрендеренном HTML есть текст и JSON-LD → «Запросить индексирование».
- [ ] Через 1–4 недели: «Индексирование страниц», «Улучшения» (Хлебные крошки, Profile page), «Основные интернет-показатели».

### 7.6. Производительность и доступность
- [ ] PageSpeed Insights (mobile и desktop): Главная, `/cases/acecase-b2c`, `/practice/design`. LCP ≤ 2,5 с, CLS ≤ 0,1, TBT ≤ 200 мс.
- [ ] Реальный iPhone (Safari) и средний Android: стекло, свайп Мэтча, карусели, чекбокс формы.
- [ ] 390 px — нет горизонтального скролла страницы.

### 7.7. Превью ссылок
- [ ] **Telegram:** ссылки на Главную, кейс и практику в «Избранное». Устаревшее превью — обновить через @WebpageBot.
- [ ] **VK:** превью в черновике поста. Кэш сбрасывается методом API `pages.clearCache`.
- [ ] **WhatsApp:** превью с картинкой. Если картинки нет — проверить вес `og:image` (≤ 300 КБ) и прямой 200-ответ.
- [ ] Twitter/X-карточка: `summary_large_image` отображается.

---

## 8. Форма обратной связи (ФОС)

Макет обновлён 2026-11-30, компонент `Form / Contact` (`2029:1839`): desktop `2012:845`, mobile `2029:1820`. Обновились все 30 экземпляров на экранах.
- Поля: **1 Имя → 2 Как связаться → 3 Подробности → 4 Откуда узнали** (подсказка «Можно без маркетинговых терминов :)» — второй строкой плейсхолдера поля 3, 2026-12-09; поле 4 «Откуда вы обо мне узнали? (необязательно)» — свободный ввод до 200 символов, `heard_from`, добавлено 2026-12-18, в Figma пока нет).
- **Бэкенд (2026-12-09):** `POST /api/leads` → Symfony (PHP) → PostgreSQL на VPS Selectel → уведомление в Telegram/почту без ПДн → заявка в админке (Angular). Архитектура — `HANDOFF.md` §11.
- Над кнопкой — **чекбокс в одну строку**. Компонент `Checkbox` `2092:4846`: Off / On, 20×20, r6; On — `accent/sage-strong` с белой галочкой.

```html
<section id="form" aria-labelledby="form-title">
  <h2 id="form-title">Что у вас здесь происходит?</h2>
  <p>Расскажите в форме ниже. Разберёмся.</p>
  <form action="/api/leads" method="post">
    <label class="visually-hidden" for="f-name">Имя</label>
    <input id="f-name" name="name" autocomplete="name" required maxlength="80" placeholder="Имя">

    <label class="visually-hidden" for="f-contact">Как с вами связаться</label>
    <input id="f-contact" name="contact" type="text" required maxlength="200"
           autocomplete="off" placeholder="Как связаться: телефон, @ник или ссылка">

    <label class="visually-hidden" for="f-msg">О проекте</label>
    <textarea id="f-msg" name="message" rows="5" maxlength="3000"
              placeholder="Поделитесь подробностями о проекте и сути задач"></textarea>
    <p class="hint">Можно без маркетинговых терминов :)</p>

    <label class="visually-hidden" for="f-heard">Откуда вы обо мне узнали? Необязательно</label>
    <input id="f-heard" name="heard_from" maxlength="200" autocomplete="off"
           placeholder="Откуда вы обо мне узнали? (необязательно)">

    <label class="consent">
      <input type="checkbox" name="consent" value="yes" required>
      <span>Даю согласие на <a href="/privacy#consent" target="_blank">обработку данных</a></span>
    </label>

    <input type="text" name="company" tabindex="-1" autocomplete="off" class="hp" aria-hidden="true"> <!-- honeypot -->
    <button type="submit">Обсудить проект <span aria-hidden="true">↗</span></button>
  </form>
</section>
```

- **Поле «Как связаться»** — одно, свободного формата. Принимаем телефон, `@ник`, ссылки `t.me/…`, `wa.me/…`, `vk.com/…`, `max.ru/…` или e-mail. Проверка мягкая: обязательное поле, от 3 символов. Строгую маску телефона не ставить, иначе ник не ввести.
- **Обязательные поля:** имя, способ связи, согласие. «Подробности» и «Откуда узнали» — по желанию: так ниже порог отправки. Если автор хочет сделать их обязательными — это **YELLOW**.
- **Чекбокс:** вся подпись кликабельна (`<label>`), зона нажатия ≥ 44 px по высоте за счёт padding. Без отметки кнопку не блокируем: при отправке показываем под чекбоксом «Отметьте согласие, чтобы отправить форму» и ставим фокус на чекбокс.
- **Доказательство согласия** (хранится вместе с заявкой): дата и время, IP, URL страницы, версия текста согласия (`consent_version`).
- **Хранение и доставка заявок — в РФ** (ч. 5 ст. 18 152-ФЗ): база PostgreSQL на сервере Selectel. В Telegram и на почту уходит только «Новая заявка #N» + ссылка в админку, без имени, контактов и текста — так нет трансграничной передачи (`PRIVACY_POLICY.md`, раздел D).
- **Антиспам:** honeypot + rate limit по IP. При необходимости — Yandex SmartCaptcha (невидимая).
- **Успех:** вместо формы — состояние `Form / Contact` State=Success (кот + «Кажется, намечается что-то интересное.» / «Ваша заявка уже у меня. Скоро свяжусь — обсудим, как превратить идеи в результат.», утверждено 2026-12-09) и цель в Метрике.
- Форма не меняет URL: отдельная страница «спасибо» не нужна. Если она будет — `noindex`.

---

## 9. Что ещё нужно от заказчика

| # | Что | Куда пойдёт | Статус |
|---|---|---|---|
| 1 | Домен | `{{DOMAIN}}` везде | ✅ julierez.ru, без `www` — 2026-12-09 |
| 2 | Ссылки соцсетей и e-mail | футер, `sameAs`, `/privacy` | на этапе разработки |
| 3 | Портрет и обложки для OG | `og:image`, JSON-LD | согласовать кадры по 4.2 |
| 4 | Favicon | 5.3 | аватар из шапки ✔ |
| 5 | Данные оператора ПДн: ФИО полностью, статус (НПД или ИП), ИНН, e-mail, куда приходят заявки, используется ли Метрика | `PRIVACY_POLICY.md` | ждём |
| 6 | Выбор варианта 404 и тексты | 1.5 | ✅ вариант B, тексты и кадры с котятами — 2026-12-01 |
| 7 | Цифры B2C: 98,2 или 98,4 тыс.; год начала периода | кейс, JSON-LD | ждём |
| 8 | Дата публикации кейсов | `datePublished` | ждём |
| 9 | Даты роликов для `VideoObject.uploadDate` (есть только год) | `/practice/reels` | по желанию |
| 10 | Доступы: DNS, Яндекс Вебмастер и Метрика, Google Search Console | раздел 7 | к релизу |
| 11 | Ролик TenChat и слайды Yoliba | кейс ЛБ | ✅ 2026-12-08 (VK-клипы + 7 фото) |
