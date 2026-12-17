# api — Symfony

PHP 8.3 + Symfony: `POST /api/leads`, `consent_log`, уведомления без персональных данных, API админки.
Архитектура — `docs/HANDOFF.md` §11.3, поля и валидация формы — `docs/SEO_SPEC.md` §8.

## Состояние (2026-12-17)

Готово: Symfony 7.4 LTS (PHP ≥ 8.3, Doctrine ORM 3 / DBAL 4), PostgreSQL ≥ 16, таблицы `lead`, `consent_log` и `admin_user`. `POST /api/leads` — с валидацией, honeypot, лимитом по IP, проверкой Origin и идемпотентностью. API админки — вход, список заявок, карточка, статус и заметка. 28 тестов на настоящем PostgreSQL. Пока нет: уведомлений (outbox), удаления по сроку хранения.

| Файл | Назначение |
|---|---|
| `src/Controller/LeadController.php` | Порядок: Origin → разбор → повтор по ключу → лимит → транзакция |
| `src/Lead/LeadRequestParser.php` | Поля формы — строго (422), метаданные — в null при неизвестном значении |
| `src/Lead/LeadDictionary.php` | Закрытые наборы `form_id`, `cta_source`, `cta_text`, `service_id` из `docs/ANALYTICS_MAP.md` |
| `src/Lead/LeadWriter.php` | `INSERT … ON CONFLICT (idempotency_key) DO NOTHING RETURNING id` + `consent_log` в одной транзакции |
| `src/Admin/*` | API админки: вход (firewall `admin`), сроки сессии и Origin, заявки через DBAL, команда `app:admin:set-password` |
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
| 422 | `validation_failed` + `fields` (`name`, `contact`, `message`, `consent`, `page`), либо `rejected` | Ошибки полей; заполнена ловушка `company` |
| 429 | `rate_limited` + `Retry-After` | Больше 5 новых заявок с IP за 10 минут |
| 5xx | `server_error` | Сбой БД и пр.; подробности в ответ не попадают |

Все ошибки — `{"success":false,"error":…}` без `lead_id`, фронт показывает «Не получилось отправить». Номера заявок могут идти с пропусками: отклонённые повторы расходуют значения последовательности.

## Админка: /api/admin/

Работает только на `admin.julierez.ru`, на основном домене nginx отвечает 404. Сессия хранится в cookie `jr_admin` (`HttpOnly`, `Secure`, `SameSite=Strict`, путь `/api/admin`). Изменяющие запросы с чужим Origin получают 403 (`ADMIN_ORIGINS`). Сессия заканчивается после 30 минут без действий и через 12 часов после входа. Пароль хранится как argon2id, длина не меньше 16 символов. Пользователей создаёт только команда `php bin/console app:admin:set-password <логин>`.

| Запрос | Ответ |
|---|---|
| `POST /api/admin/login` `{"login","password"}` | 200 `{"login"}` + cookie; 401 `invalid_credentials` (одинаково для неверного логина и пароля); 429 `too_many_attempts` + `retry_after_minutes` после 5 неудач за 15 минут |
| `POST /api/admin/logout` | 204, сессия уничтожена |
| `GET /api/admin/me` | 200 `{"login"}` или 401 `unauthorized` |
| `GET /api/admin/leads?status=new,in_progress&q=…&page=1` | `{"items","total","page","per_page":50,"counts":{"new","in_progress","closed"}}`; поиск по имени, контакту, сообщению и заметке, сортировка от новых |
| `GET /api/admin/leads/{id}` | карточка: поля формы, `form` (контекст кнопки), `attribution` (UTM, ClientID), `consent` (журнал согласия); 404 |
| `PATCH /api/admin/leads/{id}` `{"status"?, "note"?}` | обновлённая карточка; 422 `validation_failed` (`status` ∉ new/in_progress/closed, заметка длиннее 5000 символов); 404 |

Без входа любой запрос получает 401 `unauthorized`. Даты отдаются в UTC (ISO 8601), админка показывает их в часовом поясе браузера.

## Контракт POST /api/leads

Обе формы отправляют JSON с полями `name`, `contact`, `message`, `consent` («yes»), `company` (ловушка для ботов), `page` (путь страницы отправки), `landing_page` (путь первой страницы визита), `referrer` (внешний origin или пустая строка) и `utm` (объект с необязательными `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `utm_term` до 256 символов каждый).

Сервер проверяет данные и сохраняет заявку и согласие в одной транзакции. Только после успешного COMMIT он возвращает HTTP 201 с Content-Type application/json и идентификатором сохранённой записи.

```json
{"success": true, "lead_id": 123}
```

`lead_id` — положительное безопасное целое число JavaScript или непустая строка. Большие идентификаторы передаются строкой. При ошибке валидации, откате или сбое БД сервер возвращает 4xx или 5xx без идентификатора и без признака успеха. Постановка в очередь не подтверждает сохранение.

### Атрибуция, повторы и уведомления

После согласия запрос может включать `client_id` (строка ClientID Яндекс Метрики), `source` (utm_source, иначе referral или direct), `landing_page`, `referrer` и `utm`. Для новой вкладки без источника используется direct. Срок сохранения контекста в sessionStorage — 30 минут после загрузки страницы или последнего обновления при событиях (не чаще раза в минуту). При отказе либо недоступности счётчика сервер должен принять заявку без отсутствующих полей. Путь отправки `page` передаётся всегда. Не доверять клиентским значениям и не публиковать их в логах или уведомлениях.

При доступности randomUUID браузер отправляет заголовок `Idempotency-Key`. Повтор той же отправки после сбоя использует тот же ключ. На сервере требуется уникальный индекс ключа, атомарное сохранение заявки и согласия, проверка совпадения содержательных полей при повторе и возврат исходного lead_id для того же запроса. Для другого содержимого с тем же ключом — 409. Метаданные аналитики могут измениться между попытками. ID и дату создания назначает сервер. Сохранить ClientID как строку, пять UTM-полей, источник, origin перехода, оба пути, данные формы и дату в UTC. Не использовать ClientID как ID заявки.

Планировать email и Telegram после фиксации записи через transactional outbox с отдельным повтором доставки и уникальностью пары (lead_id, канал). В уведомлениях только факт обращения и защищённая ссылка в админку. Ошибка доставки не меняет подтверждённый результат запроса и не создаёт ещё одну заявку.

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
