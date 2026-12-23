# api — Symfony

PHP 8.3 + Symfony: `POST /api/leads`, `consent_log`, уведомления без персональных данных, API админки.
Архитектура — `docs/HANDOFF.md` §11.3, поля и валидация формы — `docs/SEO_SPEC.md` §8.

## Состояние (2026-12-17)

Готово: Symfony 7.4 LTS (PHP ≥ 8.3, Doctrine ORM 3 / DBAL 4), PostgreSQL ≥ 16, таблицы `lead`, `consent_log` и `admin_user`. `POST /api/leads` — с валидацией, honeypot, лимитом по IP, проверкой Origin и идемпотентностью. API админки — вход, список заявок, карточка, заведение и правка заявки, статус и заметки; короткие UTM-ссылки `/r/{slug}`. Уведомление о новой заявке на почту (outbox). Тесты на настоящем PostgreSQL. Пока нет: уведомлений в MAX, удаления по сроку хранения.

| Файл | Назначение |
|---|---|
| `src/Controller/LeadController.php` | Порядок: Origin → разбор → повтор по ключу → лимит → транзакция |
| `src/Lead/LeadRequestParser.php` | Поля формы — строго (422), метаданные — в null при неизвестном значении |
| `src/Lead/LeadDictionary.php` | Закрытые наборы `form_id`, `cta_source`, `cta_text`, `service_id` из `docs/ANALYTICS_MAP.md` |
| `src/Lead/LeadWriter.php` | `INSERT … ON CONFLICT (idempotency_key) DO NOTHING RETURNING id` + `consent_log` в одной транзакции |
| `src/Admin/*` | API админки: вход (firewall `admin`), сроки сессии и Origin, заявки через DBAL, команды `app:admin:set-password` и `app:leads:demo` (демо-заявки, не для прода) |
| `src/Entity/*` | Маппинг для миграций; `AdminUser` — пользователь админки (Symfony Security) |
| `migrations/` | Схема; `doctrine:schema:validate` должен быть зелёным |

### Локальный запуск

```bash
cd api
cp .env.example .env              # dev-значения; секреты — только в .env.local
composer install
# PostgreSQL: роль julierez/julierez_dev, базы julierez и julierez_test
php bin/console doctrine:migrations:migrate -n
APP_ENV=test php bin/console doctrine:migrations:migrate -n
php bin/phpunit
php -S 127.0.0.1:8000 -t public   # POST http://127.0.0.1:8000/api/leads
```

На сервере: `APP_ENV=prod`, `APP_SECRET`, `DATABASE_URL`, `SITE_ORIGIN`, `ALLOWED_ORIGINS`, `CONSENT_VERSION` в `/srv/julierez/shared/api.env.local` (вне git, подключается как `.env.local`). `vendor/` собирается локально `deploy/release.sh` и приезжает в ветке `release`; миграции и `cache:clear` выполняет `deploy/server/deploy.sh`. nginx передаёт `/api/` в php-fpm на `public/index.php` — [`deploy/README.md`](../deploy/README.md). IP для `consent_log` и лимита берётся из `REMOTE_ADDR`: если перед nginx появится балансировщик, настроить `trusted_proxies`. `CONSENT_VERSION` менять вместе с датой редакции в `site/src/components/privacy/PolicyDocument.astro`.

### Ответы

| Код | Тело | Когда |
|---|---|---|
| 201 | `{"success":true,"lead_id":N}` | Заявка и согласие зафиксированы; повтор того же ключа с тем же содержанием — тот же `lead_id` |
| 400 | `invalid_json`, `invalid_idempotency_key` | Битый JSON или ключ не UUID |
| 403 | `forbidden_origin` | Заголовок Origin не из `ALLOWED_ORIGINS` (запрос без Origin пропускается) |
| 409 | `idempotency_conflict` | Тот же ключ, другие имя/контакт/сообщение |
| 413 / 415 | `payload_too_large` / `unsupported_media_type` | Тело > 64 КБ; не JSON и не form-data |
| 422 | `validation_failed` + `fields` (`name`, `contact`, `message`, `heard_from`, `consent`, `page`), либо `rejected` | Ошибки полей; заполнена ловушка `company` |
| 429 | `rate_limited` + `Retry-After` | Больше 5 новых заявок с IP за 10 минут |
| 5xx | `server_error` | Сбой БД и пр.; подробности в ответ не попадают |

Все ошибки — `{"success":false,"error":…}` без `lead_id`, фронт показывает «Не получилось отправить». Номера заявок могут идти с пропусками: отклонённые повторы расходуют значения последовательности.

## Админка: /api/admin/

Работает только на `admin.julierez.ru`, на основном домене nginx отвечает 404. Сессия хранится в cookie `jr_admin` (`HttpOnly`, `Secure`, `SameSite=Strict`, путь `/api/admin`). Изменяющие запросы с чужим Origin получают 403 (`ADMIN_ORIGINS`). Сессия заканчивается после 30 минут без действий и через 12 часов после входа; дальше вход восстанавливает cookie «запомнить меня» `jr_admin_remember` (те же флаги и путь, 30 дней, продлевается при каждом таком восстановлении; в подписи хеш пароля — смена пароля обнуляет все устройства, «Выйти» — текущее). Пароль хранится как argon2id, длина не меньше 16 символов. Пользователей создаёт только команда `php bin/console app:admin:set-password <логин>`.

| Запрос | Ответ |
|---|---|
| `POST /api/admin/login` `{"login","password"}` | 200 `{"login"}` + cookie; 401 `invalid_credentials` (одинаково для неверного логина и пароля); 429 `too_many_attempts` + `retry_after_minutes` после 5 неудач за 15 минут |
| `POST /api/admin/logout` | 204, сессия уничтожена |
| `GET /api/admin/me` | 200 `{"login"}` или 401 `unauthorized` |
| `GET /api/admin/leads?status=new,in_progress&source=vk&q=…&page=1` | `{"items","total","page","per_page":50,"counts":{статус→N},"sources":{группа→N, none}}`; в строке — `source_group`, `form_type`, `journey_summary`; поиск по имени, контакту, сообщению, «что за задача», заметкам, № и названию услуги; `source=influencer` — все блогеры, `source=influencer:danya_volk` — один, сортировка от новых |
| `GET /api/admin/link-presets` · `POST {kind, label, value, medium?, source_group?, slug?, scope?, dated?}` · `DELETE /api/admin/link-presets/{id}` | свои кнопки «UTM и ссылки» (`utm_preset`): `kind` — source, medium, campaign, content, term; у источника — канал, группа (social, work, job_chats, influencer, other) и начало ссылки; у формата — площадка (`scope`, NULL — везде) и `dated`. Значение — латиница строчными; код формата без «_» и не qr / приставка площадки. 201; 409 `exists`; 422 `fields` или `limit` (300 кнопок); 204 / 404 |
| `GET /api/admin/leads/sources` | `{"sources": ["telegram", "influencer:danya_volk", …]}` — источники для фильтра и формы: из коротких ссылок (`SourceGroup::classify` по их utm_source/utm_medium) и из заявок; ссылка с новым источником сразу даёт строку в заявках |
| `GET /api/admin/leads/export?…` | CSV с тем же фильтром: UTF-8 с BOM, «;», время МСК, ячейки с `= + - @` экранируются апострофом (защита от формул Excel) |
| `GET /api/admin/leads/{id}` | карточка: поля формы, `source_group`, `form` (контекст кнопки), `attribution` (UTM, ClientID), `journey` + `journey_summary`, `notes`, `consent` (журнал согласия); 404 |
| `POST /api/admin/leads` `{name, contact, message?, heard_from?, service_id?, service_note?, source_group?, status?, created_at?}` | 201 карточка. Заявка «вручную» (звонок, личное сообщение, рекомендация): `form_type = manual`, без страницы, пути и согласия. `created_at` — московское `2026-12-18T14:05`, не раньше 2020 года и не в будущем; без него — сейчас. 422 `validation_failed` с `fields` |
| `PATCH /api/admin/leads/{id}` — любые из `status, name, contact, message, heard_from, service_id, service_note, source_group, created_at` | обновлённая карточка; ограничения те же, что у формы сайта (имя ≤ 80, контакт 3–200, сообщение ≤ 3000, «откуда узнали» ≤ 200, «что за задача» ≤ 200 — только у `service_id = single`, при другой услуге стирается). `created_at` меняется только у заявок «вручную», иначе 422 `readonly`. Пустое тело — 422 `fields: required`; 404 |
| `DELETE /api/admin/leads/{id}` `{"reason": "withdrawn"\|"expired"\|"spam"}` | 204. Безвозвратно: заявка, согласие и заметки (каскад). В `lead_deletion` — номер, дата заявки, кто и когда удалил, причина, без ПДн (подтверждение уничтожения, ст. 21 152-ФЗ). В дампах заявка остаётся до их ротации (14 дней). 422 `reason`; 404 |
| `POST /api/admin/leads/{id}/notes` `{"body"}` | 201 `{id, created_at, body}`; 422 (`body` пусто или длиннее 5000 символов); 404. Заметки только добавляются (`lead_note`) |

**UTM и ссылки** (`AdminLinkController`, таблица `short_link`) — короткие ссылки `julierez.ru/r/{slug}` на страницы сайта с UTM-метками:

| Запрос | Ответ |
|---|---|
| `GET /api/admin/links?q=…&source=telegram&status=active\|inactive` | `{"items","total","sources":{utm_source→N}}`, до 500 строк, от новых; в строке — поля ссылки, `clicks`, `last_click_at`, `full_url`, `short_url` |
| `GET /api/admin/links/{id}` | ссылка; 404 |
| `POST /api/admin/links` `{name, target, utm_source, utm_medium, utm_campaign, utm_content?, utm_term?, slug?}` | 201. `target` — путь (`/services#faq`) или адрес julierez.ru; .html и слэш в конце убираются; чужой домен — `foreign_host`, `utm_*` в адресе — `utm_in_target`. `slug` — `[a-z0-9-]`, до 32, приводится к строчным; пустой — сгенерируется из 6 символов без похожих букв; занятый — `taken` |
| `PATCH /api/admin/links/{id}` — `name, target, utm_*, active` | обновлённая ссылка. `slug` не меняется (`readonly`): ссылка уже может быть опубликована, для нового адреса — «Дублировать» в админке |
| `GET /api/admin/links/clicks?link=ID&from=YYYY-MM-DD\|all&to=YYYY-MM-DD&step=hour\|day\|week` | графики кликов (`short_link_click`, пишется с 20.12.2026): `{from, to, step, total, series:[{at, clicks}], devices, os, sources:[{key, clicks}], hours:[24], recent:[{id, at, device, os, source, link}], tracked_since, untracked, links?}`. `hours` — клики по московским часам суток; `recent` — 20 последних кликов периода (время до секунды), дальше — `GET /api/admin/links/clicks/recent` с теми же `link/from/to` и `before=<id>` → `{items}`. Без `link` — все ссылки, плюс `links` (топ-10 за период). Даты московские, `to` включительно; по умолчанию 30 дней, шаг по длине периода (1 день — часы, до 92 дней — дни, дальше недели); часы — до 7 дней, дни — до 400. `sources` — приложение (по User-Agent встроенного браузера) или узнанный домен Referer, иначе домен как есть, `null` — не передан. `untracked` — клики из счётчика без строки (до 20.12.2026). 404 — нет ссылки; 422 `period` / `step` |

Удаления нет — ссылку выключают (`active: false`).

`source_group` — группа или «группа:метка» из `App\Lead\SourceGroup`: площадки — просто группа (`telegram`, `tiktok`, `email`, `offline`), чаты вакансий, блогеры, рекомендации и прочие метки — с utm_source (`job_chats:mari_vacancies`, `influencer:danya_volk`, `referral:anna_k`, `other:rutube`). Без меток `referral` («Рекомендация») сайт не присваивает, её выбирают вручную. В строке списка `analytics` — посетитель разрешил аналитику (сайт прислал источник визита).

Демо-заявки для локальной админки: `php bin/console app:leads:demo` — 8 заявок с именами и текстами из макета (разные источники и пути, одна без аналитики, одна «вручную»). Повторный запуск заменяет прошлые демо (метка `request_hash = 'demo'`), `--remove` удаляет. При `APP_ENV=prod` команда отказывается работать.

Без входа любой запрос получает 401 `unauthorized`. Даты отдаются в UTC (ISO 8601), админка и CSV показывают московское время.

## Публичные адреса кроме формы

- `GET /r/{slug}` (`ShortLinkController`) — 302 на страницу сайта с UTM-метками, `Location` относительный (всегда свой домен), `Cache-Control: no-store`, `X-Robots-Tag: noindex`. 302, а не 301: назначение можно поменять в админке. Переход засчитывается (`clicks`, `last_click_at` и строка `short_link_click`: время, устройство, система, приложение, домен Referer — без IP и User-Agent, `ClickContext`), кроме HEAD, пустого User-Agent, ботов и превью мессенджеров (TelegramBot, vkShare, WhatsApp…). Выключенная ссылка ведёт на `/` без меток и не считается; неизвестная — 404 (nginx показывает страницу 404 сайта). Клики — не визиты Метрики: метки из адреса уходят в первый hit счётчика только при согласии на cookies.

## Контракт POST /api/leads

Обе формы отправляют JSON с полями `name`, `contact`, `message`, `heard_from` (необязательный ответ «Откуда вы обо мне узнали?», до 200 символов), `consent` («yes»), `company` (ловушка для ботов), `page` (путь страницы отправки), `landing_page` (путь первой страницы визита), `referrer` (внешний origin или пустая строка) и `utm` (объект с необязательными `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `utm_term` до 256 символов каждый).

Сервер проверяет данные и сохраняет заявку и согласие в одной транзакции. Только после успешного COMMIT он возвращает HTTP 201 с Content-Type application/json и идентификатором сохранённой записи.

```json
{"success": true, "lead_id": 123}
```

`lead_id` — положительное безопасное целое число JavaScript или непустая строка. Большие идентификаторы передаются строкой. При ошибке валидации, откате или сбое БД сервер возвращает 4xx или 5xx без идентификатора и без признака успеха. Постановка в очередь не подтверждает сохранение.

### Атрибуция, повторы и уведомления

После согласия запрос может включать `client_id` (строка ClientID Яндекс Метрики), `source` (utm_source, иначе referral или direct), `landing_page`, `referrer`, `utm` и `journey` — путь до заявки за текущий визит (`site/src/scripts/analytics/journey.ts`, до 100 шагов `{ago, type: page|work|video|cta|service|contact, path, title?, id?, kind?, slides?, percent?}`, `ago` — секунды до отправки). Сервер считает время шага от момента записи, битые шаги отбрасывает (`JourneyParser`), из `utm_source`/`referrer` вычисляет `source_group` (`SourceGroup`). Сбор пути описан в политике (п. 2.3, 7.3, редакция 18.12.2026, `CONSENT_VERSION=2026-12-18`). Для новой вкладки без источника используется direct. Срок сохранения контекста в sessionStorage — 30 минут после загрузки страницы или последнего обновления при событиях (не чаще раза в минуту). При отказе либо недоступности счётчика сервер должен принять заявку без отсутствующих полей. Путь отправки `page` передаётся всегда. Не доверять клиентским значениям и не публиковать их в логах или уведомлениях.

При доступности randomUUID браузер отправляет заголовок `Idempotency-Key`. Повтор той же отправки после сбоя использует тот же ключ. На сервере требуется уникальный индекс ключа, атомарное сохранение заявки и согласия, проверка совпадения содержательных полей при повторе и возврат исходного lead_id для того же запроса. Для другого содержимого с тем же ключом — 409. Метаданные аналитики могут измениться между попытками. ID и дату создания назначает сервер. Сохранить ClientID как строку, пять UTM-полей, источник, origin перехода, оба пути, данные формы и дату в UTC. Не использовать ClientID как ID заявки.

**Уведомления (готово: почта; MAX — следующим каналом).** Вместе с заявкой в той же транзакции пишется строка `notification_outbox`. После ответа посетителю (`kernel.terminate`) `App\Notification\LeadNotifier` отправляет одно письмо на все неотправленные строки: тема и текст «Новая заявка на сайте julierez.ru», ссылка «Открыть административную панель» (`ADMIN_URL`, страница входа). Номера заявки, имени, контакта и текста в письме нет. Ошибка отправки не влияет на заявку: строка остаётся в очереди с `last_error`, `app:notify:send` (cron раз в 5 минут) повторяет до 20 раз. Повтор того же `Idempotency-Key` уведомления не создаёт; удалённая заявка уносит свою строку очереди. Настройки — `MAILER_DSN` (SMTP Яндекса с паролем приложения), `NOTIFY_EMAIL_FROM` (тот же ящик), `NOTIFY_EMAIL_TO` (через запятую); пустой отправитель или получатели — отправки нет. Telegram с российского сервера недоступен (`api.telegram.org`, декабрь 2026).

Для согласования с разработчиком админки — статус, услуга, сумма предложения, фактическая оплата, дата оплаты, причина отказа, комментарий, ручной ввод с источником обращения и необязательным ClientID. Сохранённых ID и дат должно хватить для будущей привязки офлайн-конверсий. Экспорт и серверные интеграции пока не включены. См. [карту событий](../docs/METRIKA.md).

### Контекст обращения для CRM

Плоские поля JSON вместе с данными формы, пример для разбора одной заявки (только фрагмент метаданных).

```json
{
  "page": "/services",
  "origin_page_path": "/services",
  "origin_page_id": "services",
  "form_id": "contact_modal",
  "form_type": "modal",
  "cta_id": "services_discuss_audit",
  "cta_source": "formats",
  "cta_text": "Обсудить формат",
  "section_id": "formats",
  "section_position": 3,
  "service_id": "audit",
  "landing_page": "/",
  "source": "avito",
  "utm": {"utm_source": "avito", "utm_medium": "cpc"},
  "referrer": ""
}
```

Контекст текущей формы (от page до service_id) является описанием самой заявки. Передаётся и при отказе от аналитики. service_id есть только для конкретного формата, cta_text только у кнопки, section_position только у пронумерованного блока. Без аналитического согласия исключены landing_page, source, utm, referrer и client_id. Ожидается совместимость со старым клиентом без новых полей.

Проверять метаданные по [карте](../docs/ANALYTICS_MAP.md), неизвестные значения отбрасывать без потери самой заявки. Хранить снимок первой подтверждённой отправки в nullable-полях записи lead, при повторе ключа не заменять источник. Позиция — положительное целое, пути — разрешённые публичные пути без query и hash. Текст кнопки восстанавливать по ID либо проверять по словарю. Ограничить доступ к меткам и referrer. CRM связывает заказ и историю статусов по серверному ID заявки. Дату, сумму, валюту и статус оплаты подтверждает сервер. В браузерную цель эти данные не входят.
