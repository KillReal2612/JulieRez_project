# Аналитика julierez.ru · 114972544

Карта ветки `codex/leads-form`. Данные в таблицах описывают клиентскую реализацию. Получение событий кабинетом и запись в CRM требуют отдельной проверки.

[Справочник всех работ и кадров](PORTFOLIO_INVENTORY.md) · [Настройки счётчика](METRIKA.md)

## 1. Карта событий

На страницах кейсов к hit и событиям добавляются case_id и project_id. **W** включает portfolio_id, portfolio_category, project_id, content_type, portfolio_type, item_id, slide_total, portfolio_position при наличии карточки и series_id для многостраничной работы. **V** также включает project_id, portfolio_id, portfolio_category и content_type.

В каждой строке **P** означает `page_id, page_path, page_type, section_id, section_position, entry_source`. Позиция передаётся только для блоков из раздела 4. **F** означает `form_id, form_type, cta_id, cta_source, origin_page_id, origin_page_path`, плюс `cta_text` у реальной кнопки и `service_id` у формата. **V** означает `video_id, video_category, video_platform, video_location, portfolio_type` и при известной длительности `video_duration, progress_percent`.

| Название цели | Event ID | Условие срабатывания | Все динамические параметры | Статус |
|---|---|---|---|---|
| Показ формы | form_view | Видна часть формы, один раз для данной точки на просмотр страницы | P + F | Реализовано |
| Начало заполнения | form_start | Первое изменение обязательного текстового поля для точки на просмотр | P + F | Реализовано |
| Попытка | form_submit | До валидации, повторы во время запроса исключены | P + F | Реализовано |
| Ошибка | form_error | Одна причина на неудачную попытку | P + F + error_type | Реализовано |
| Заявка | lead_success | HTTP 2xx, JSON success строго true и новый непустой строковый либо целый положительный безопасный lead_id | P + F | Клиент готов, ждёт БД |
| Кнопка обращения | cta_click | Кнопка открыла диалог формы | P + F | Реализовано |
| Внешняя связь | contact_click | Клик по почте или профилю, исключая разработчика и плеер | P + contact_channel, contact_location, contact_id, channel, contact_purpose | Реализовано |
| Услуга | service_open | Выбран другой формат мышью, касанием или клавиатурой, без начального выбора | P + service_id, service_category, service_position, service_group | Реализовано |
| Карточка кейса | case_click | Клик по ключевому кейсу или категории практики | P + case_id, case_category, case_position, destination_path, project_id для кейса или portfolio_category для раздела | Реализовано |
| Работа | portfolio_open | Диалог работы, включая прямой адрес и смену работы. Для встроенной карусели Yoliba при первом просмотренном кадре | P + W | Реализовано |
| Просмотр кадра | portfolio_slide_view | Видимый загруженный слайд ≥500 мс, один раз за открытие серии | P + W + slide_id, slide_index | Реализовано |
| Полный просмотр | portfolio_complete | Все уникальные кадры просмотрены за одно открытие | P + W + slides_viewed, depth_percent | Реализовано |
| Закрытие | portfolio_close | Закрытие серии, смена работы или уход со страницы | P + W + slides_viewed, depth_percent | Реализовано |
| Просмотр блока | section_view | Условие из раздела 4 | P | Реализовано |
| Старт видео | video_start | VK подтвердил started, resumed или timeupdate при воспроизведении | P + V | Зависит от VK |
| Просмотр 75% | video_engaged | Суммарно просмотрено ≥75% уникальных интервалов | P + V | Зависит от VK |

## 2. Карта страниц

| Название страницы | URL | Page ID | Page Type |
|---|---|---|---|
| Главная | / | home | page |
| Услуги | /services | services | page |
| Подход | /approach | approach | page |
| Кейсы | /cases | cases | page |
| AceCase B2B | /cases/acecase-b2b | case_acecase-b2b | case |
| AceCase B2C | /cases/acecase-b2c | case_acecase-b2c | case |
| HR | /cases/personal-brand | case_personal-brand | case |
| Обо мне | /about | about | page |
| Политика | /privacy | privacy | system |
| Ролики | /practice/reels | reels | portfolio |
| Съёмки | /practice/shoots | shoots | portfolio |
| Дизайн | /practice/design | design | portfolio |
| Публикации | /practice/design/posts | design_posts | portfolio |
| Визуал | /practice/visual | visual | portfolio |
| Агентство | /practice/visual/digital-agency | visual_digital-agency | portfolio |
| Глинка | /practice/visual/glinka | visual_glinka | portfolio |
| Le Mondo | /practice/visual/le-mondo-delif | visual_le-mondo-delif | portfolio |
| Селлер | /practice/visual/seller-wb | visual_seller-wb | portfolio |
| Кроссовки | /practice/visual/sneakers | visual_sneakers | portfolio |
| Веб-дизайнер | /practice/visual/web-designer | visual_web-designer | portfolio |
| Неизвестный адрес | /404 | not_found | system |

/practice перенаправляет. Неизвестный URL сводится к /404. При смене пути проекта в «Визуале» фиксируется новый hit, смена query, хеша, вкладки или слайда исключена.

## 3. Карта кнопок

Вместо `{page_id}` подставляется ID из таблицы выше. В списке «Визуала» после закрытия проекта действует `visual`. На первом экране отдельной кнопки нет. Встроенная форма получает собственную точку без cta_click. Кнопка отправки сохраняет исходную точку.

| Страница | Блок | Текст кнопки | CTA ID | CTA Source | Открываемая форма | Service ID |
|---|---|---|---|---|---|---|
| Все | Шапка | Обсудить задачу | {page_id}_header | header | contact_modal | — |
| Все | Мобильное меню | Обсудить задачу | {page_id}_mobile_menu | mobile_menu | contact_modal | — |
| /404 | Ошибка | Обсудить задачу | not_found_404 | 404 | contact_modal | — |
| Все кроме /404 | Перед футером | Обсудить проект | {page_id}_inline_form | inline_form | contact_inline | — |
| /services | formats | Обсудить формат | services_discuss_consult | formats | contact_modal | consult |
| /services | formats | Обсудить формат | services_discuss_audit | formats | contact_modal | audit |
| /services | formats | Обсудить формат | services_discuss_strategy | formats | contact_modal | strategy |
| /services | formats | Обсудить формат | services_discuss_support | formats | contact_modal | support |
| /services | formats | Обсудить формат | services_discuss_manage | formats | contact_modal | manage |
| /services | formats | Обсудить формат | services_discuss_single | formats | contact_modal | single |
| /, /services, /approach, /about | match (карточка «Вау, вот это мэтч!») | Оставить заявку | {page_id}_match | match | contact_modal | — |

## 4. Карта смысловых блоков

**Порог** — непрерывно не менее секунды видно ≥50% меньшей из высот блока и окна. В фоновой вкладке или под диалогом отсчёт прерывается. Один раз за просмотр страницы. Номер отражает порядок в DOM, включая вложенные и раскрываемые блоки. У родительского и дочернего блока разные ID. Шапка, меню и футер отмечаются при действиях. У проектов с отдельным URL открытие фиксирует portfolio_open, фоновые секции списка учитываются после возврата на /practice/visual.

| Страница | Название блока | Section ID | Условие фиксации просмотра |
|---|---|---|---|
| / | 1. Вводный блок | hero | Порог |
| / | 2. Результаты | results | Порог |
| / | 3. Ключевые кейсы | key_cases | Порог |
| / | 4. Ситуации | situations | Порог |
| / | 5. Мэтч | match | Порог |
| / | 6. Связаться | contact | Порог |
| /services | 1. Вводный блок | hero | Порог |
| /services | 2. Направления | directions | Порог |
| /services | 3. Форматы работы | formats | Порог |
| /services | 4. Мэтч | match | Порог |
| /services | 5. Связаться | contact | Порог |
| /approach | 1. Как я работаю | steps | Порог |
| /approach | 2. Разобраться | approach_step-1 | Порог |
| /approach | 3. Результат | approach_step-2 | Порог |
| /approach | 4. Контент | approach_practice | Порог |
| /approach | 5. Внедрение | approach_step-4 | Порог |
| /approach | 6. Ключевые кейсы | key_cases | Порог |
| /approach | 7. Мэтч | match | Порог |
| /approach | 8. Связаться | contact | Порог |
| /cases | 1. Ключевые кейсы | key_cases | Порог |
| /cases | 2. Работы | portfolio | Порог |
| /cases | 3. Связаться | contact | Порог |
| /cases/acecase-b2b | 1. Вводный блок | hero | Порог |
| /cases/acecase-b2b | 2. Развитие бренда | brand | Порог |
| /cases/acecase-b2b | 3. Результаты кейса | case_results | Порог |
| /cases/acecase-b2b | 4. Метрики | metrics | Порог |
| /cases/acecase-b2b | 5. Связаться | contact | Порог |
| /cases/acecase-b2c | 1. Вводный блок | hero | Порог |
| /cases/acecase-b2c | 2. Результаты кейса | case_results | Порог |
| /cases/acecase-b2c | 3. Соцсети | socials | Порог |
| /cases/acecase-b2c | 4. Pinterest | pinterest | Порог |
| /cases/acecase-b2c | 5. Магазин | store | Порог |
| /cases/acecase-b2c | 6. Коммерческие результаты | commercial_results | Порог |
| /cases/acecase-b2c | 7. Связаться | contact | Порог |
| /cases/personal-brand | 1. Вводный блок | hero | Порог |
| /cases/personal-brand | 2. Результаты кейса | case_results | Порог |
| /cases/personal-brand | 3. Команда | team | Порог |
| /cases/personal-brand | 4. Реклама | ads | Порог |
| /cases/personal-brand | 5. Связаться | contact | Порог |
| /about | 1. Вводный блок | hero | Порог |
| /about | 2. Профессиональный путь | career | Порог |
| /about | 3. Обучение | education | Порог |
| /about | 4. Награда | award | Порог |
| /about | 5. Мэтч | match | Порог |
| /about | 6. Связаться | contact | Порог |
| /privacy | 1. Политика | policy | Порог |
| /privacy | 2. Согласие | consent | Порог |
| /privacy | 3. Связаться | contact | Порог |
| /practice/reels | 1. Работы | portfolio | Порог |
| /practice/reels | 2. Ролики · events | reels_events | Порог |
| /practice/reels | 3. Ролики · expert | reels_expert | Порог |
| /practice/reels | 4. Ролики · travel | reels_travel | Порог |
| /practice/reels | 5. Ролики · product | reels_product | Порог |
| /practice/reels | 6. Ролики · beauty | reels_beauty | Порог |
| /practice/reels | 7. Ролики · atmosphere | reels_atmosphere | Порог |
| /practice/reels | 8. Ролики · scripts | reels_scripts | Порог |
| /practice/reels | 9. Другой контент | other_practices | Порог |
| /practice/reels | 10. Связаться | contact | Порог |
| /practice/shoots | 1. Работы | portfolio | Порог |
| /practice/shoots | 2. Другой контент | other_practices | Порог |
| /practice/shoots | 3. Связаться | contact | Порог |
| /practice/design | 1. Вводный блок | hero | Порог |
| /practice/design | 2. Работы | portfolio | Порог |
| /practice/design | 3. Клиент · acecase | client_acecase | Порог |
| /practice/design | 4. Клиент · hr-expert | client_hr-expert | Порог |
| /practice/design | 5. Клиент · realtor | client_realtor | Порог |
| /practice/design | 6. Клиент · clinic | client_clinic | Порог |
| /practice/design | 7. Клиент · ecofur | client_ecofur | Порог |
| /practice/design | 8. Клиент · sneakers | client_sneakers | Порог |
| /practice/design | 9. Другой контент | other_practices | Порог |
| /practice/design | 10. Связаться | contact | Порог |
| /practice/design/posts | 1. Вводный блок | hero | Порог |
| /practice/design/posts | 2. Работы | portfolio | Порог |
| /practice/design/posts | 3. Клиент · anastasia | client_anastasia | Порог |
| /practice/design/posts | 4. Клиент · acecase | client_acecase | Порог |
| /practice/design/posts | 5. Другой контент | other_practices | Порог |
| /practice/design/posts | 6. Связаться | contact | Порог |
| /practice/visual | 1. Работы | portfolio | Порог |
| /practice/visual | 2. Другой контент | other_practices | Порог |
| /practice/visual | 3. Связаться | contact | Порог |
| /404 | 1. Ошибка 404 | not_found | Порог |

## 5. Справочник параметров

F — cta_click и пять событий формы, V — обе цели видео. Старые поля channel, service_group, portfolio_type и item_id сохранены для совместимости.

| Параметр | Назначение | Значения | Пример | События |
|---|---|---|---|---|
| page_id | Текущая страница | Раздел 2 | services | Все |
| page_path | Нормализованный путь | Раздел 2 | /services | Все |
| page_type | Тип страницы | page, system, case, portfolio, article | page | Все |
| entry_source | Первая категория привлечения — по схеме UTM (как группы заявок, `SourceGroup`): чат, блогер, рекомендация — по каналу utm_medium, площадка — по utm_source | telegram, threads, instagram, vk, dzen, tiktok, youtube, max, pinterest, hh, avito, yandex, google, direct_yandex, email, offline, job_chats, influencer, recommendation, other_tagged; без меток — referral, direct | job_chats | Все |
| section_id | Блок действия или инициатор | Раздел 4, header, mobile_menu, footer, резерв content или modal_direct | formats | Все |
| section_position | Порядок блока | С 1 по разделу 4, если применимо | 3 | Все с блоком |
| form_id | Экземпляр | contact_modal, contact_inline | contact_modal | F |
| form_type | Представление | inline, modal | modal | F |
| cta_id | Точка обращения | Раздел 3, резерв {page_id}_modal_direct | services_discuss_audit | F |
| cta_source | Расположение | header, mobile_menu, formats, match, 404, inline_form, modal_direct | formats | F |
| cta_text | Подпись инициатора | Обсудить задачу, Обсудить формат, Обсудить проект, Оставить заявку | Обсудить формат | F с кнопкой |
| origin_page_id | Страница начала | Раздел 2 | services | F |
| origin_page_path | Путь начала | Раздел 2 | /services | F |
| service_id | Формат работы | consult, audit, strategy, support, manage, single | audit | service_open, F из формата |
| error_type | Причина | validation_error, consent_missing, network_error, server_error | server_error | form_error |
| contact_channel, channel | Канал | email, telegram, instagram, vk, youtube, tiktok, max, pinterest | telegram | contact_click |
| contact_location | Место ссылки | footer, policy, consent, hero, socials, pinterest | footer | contact_click |
| contact_id | Конкретная ссылка | Страница + блок + канал, для дублей суффикс primary, secondary или ID пункта политики | home_footer_telegram | contact_click |
| contact_purpose | Назначение | contact для почты и Telegram в футере, social для профилей | social | contact_click |
| service_category, service_group | Группа услуги | format | format | service_open |
| service_position | Номер формата | 1–6 | 2 | service_open |
| case_id | Ключ карточки | acecase-b2b, acecase-b2c, personal-brand, visual, shoots, reels, design | visual | case_click |
| case_category | Тип карточки | key_case, practice | practice | case_click |
| case_position | Номер в группе на странице | С 1 | 1 | case_click |
| destination_path | Путь назначения | /cases/… или /practice/… | /practice/visual | case_click |
| project_id | Ключ клиента или проекта | Справочник работ | mcross | case_click для кейса, страницы кейсов, W, V |
| portfolio_id | Конкретная работа | Тип + ID | visual_sneakers | W, V |
| item_id | Рабочий ID | Slug или ID публикации | sneakers | W |
| portfolio_category | Группа работ | Вкладка, тип съёмки, ключ клиента, раздел либо reels, award, case | concepts | W, V, case_click для раздела |
| content_type | Тип контента | visual, shoots, posts, stories, carousel, video | visual | W, V |
| portfolio_position | Позиция уникальной карточки | С 1 при наличии | 1 | W |
| portfolio_type | Прежний тип работы или видео | content_type либо reels, case, award | reels | W, V |
| series_id | Серия | Префикс series_ + portfolio_id | series_visual_sneakers | W при 2+ кадрах |
| slide_total | Всего кадров | Целое от 1 | 5 | W |
| slide_id | Постоянный ID кадра | Справочник | stories_acecase-1_6ed7514803cd | portfolio_slide_view |
| slide_index | Порядок показа | От 1 до slide_total | 1 | portfolio_slide_view |
| slides_viewed | Количество разных просмотренных кадров | 0…slide_total | 2 | portfolio_complete, portfolio_close |
| depth_percent | Доля просмотренных кадров, округление вниз | 0…100 | 40 | portfolio_complete, portfolio_close |
| video_id | Ключ VK | oid_id | -243850647_456239028 | V |
| video_category | Рубрика | ID рубрики Reels без префикса reels_, case, award | events | V |
| video_platform | Плеер | vk | vk | V |
| video_location | Блок плеера | reels_…, ads, award | reels_events | V |
| video_duration | Секунды по данным плеера | Число больше 0 | 30.11 | V при наличии |
| progress_percent | Доля уникально просмотренного | 0–100, округление вниз | 75 | V при наличии |

## 6. Карта данных CRM

[Контракт POST /api/leads](../api/README.md). При отказе от аналитики сохраняется только контекст самой формы, без истории посещений. Метаданные недоверенные. Запись всех полей в БД пока проектная.

| Поле | Источник данных | Передача в API | Сохранение в БД | Статус |
|---|---|---|---|---|
| name, contact, message | Ввод | JSON | lead | Только API, без Метрики |
| consent | Чекбокс заявки | yes | consent_log + версия и время | Нужен сервер |
| page | Путь при submit | Всегда | lead.page | Клиент готов |
| form_id, form_type | Экземпляр формы | Всегда | Поля lead | Клиент готов |
| origin_page_id, origin_page_path | Инициатор | Всегда | Поля lead | Клиент готов |
| cta_id, cta_source, section_id | Точка обращения | Всегда | Поля lead | Клиент готов |
| service_id, section_position, cta_text | Формат, место, безопасная подпись | При наличии | Nullable | Клиент готов |
| client_id | getClientID | При согласии и доступном ID | Строка | Нужен тестовый счётчик |
| utm_source, utm_medium, utm_campaign, utm_content, utm_term | Входной URL | В объекте utm с согласием, до 256 символов на поле | Отдельные поля | Клиент готов |
| source | utm_source, иначе referral или direct | С согласием | lead.source | Клиент готов |
| referrer | Внешний origin без пути или пустая строка | С согласием | lead.referrer | Клиент готов |
| landing_page | Первый известный путь | С согласием | lead.landing_page | Клиент готов |
| Idempotency-Key | randomUUID | Заголовок при доступности | Уникальный индекс | Нужен сервер |
| lead_id | Сервер | В ответе после COMMIT | Первичный ключ | Нужен сервер |
| status, paid_at, amount, currency | CRM и платёжная система | Отдельная интеграция | Связь с lead_id | Запланировано |

Атрибуция хранится в sessionStorage вкладки с окном 30 минут между обновлениями. При активности время обновляется не чаще раза в минуту. Новая внешняя посадка может начать новый визит. При недоступном хранилище данные ограничены документом. Переходы до согласия восстановить нельзя. Если ClientID ещё не получен или заблокирован, форма отправляется сразу. Контекст попытки фиксируется до запроса. При закрытии диалога его источник сбрасывается, уже отправленная попытка сохраняет собственный снимок.

## 6a. Путь до заявки (админка)

С 2026-12-18 сайт при согласии на аналитику записывает путь текущего визита в `sessionStorage` (`jr.journey.v1`, `site/src/scripts/analytics/journey.ts`) и отправляет его с заявкой в поле `journey`. В Метрику путь не уходит. Шаги: `page` (hit), `work` (portfolio_open + кадры по portfolio_slide_view), `video` (охват из video_start/engaged), `cta` (cta_click), `service` (service_open), `contact` (contact_click). Не больше 100 шагов, первый — вход на сайт. Сбрасывается вместе с контекстом визита (новый источник или 30 минут без действий) и при отказе от cookies. Основание — политика, п. 2.3 и 7.3 (редакция 18.12.2026).

## 7. Инструкция для маркетолога

1. В счётчике 114972544 откройте «Цели». По [инструкции](METRIKA.md) проверьте 16 самостоятельных целей типа «Целевое событие» с точным совпадением Event ID. Если цель существует только внутри составной цели, её параметры из reachGoal не попадут в [отчёт «Параметры событий»](https://yandex.ru/support/metrica/ru/reports/event-params). Отдельные цели для значений создавать не требуется.
2. Откройте **Отчёты → Содержание → Параметры событий**. После появления данных выберите нужную цель, раскройте ключ параметра и его значения. Сравнивайте достижения выбранной цели за один период. Сохраните отдельные отчёты для заявок, кликов, просмотров форм, ошибок и контента. Проверьте доступные группировки и сегменты в вашем кабинете на тестовом счётчике. Параметры передаются [объектом в reachGoal](https://yandex.ru/support/metrica/ru/objects/reachgoal).
3. **Страницы и источник.** Для lead_success сравните origin_page_id и entry_source. Для объёма трафика используйте стандартные отчёты страниц входа и просмотров. Хиты очищены от query и внешнего referrer, поэтому штатная UTM-атрибуция может быть неполной. entry_source берётся из utm_medium (чат вакансий, блогер, рекомендация) или utm_source первого входа по схеме меток, иначе из признака внешнего перехода. Остальные рекламные метки смотрите в CRM. Отдельно сравните мобильный и десктопный трафик стандартным сегментом устройств.
4. **Точки обращения.** Сопоставьте cta_click и lead_success по одному cta_id. Например, services_header и services_discuss_audit различают шапку и аудит. Отношение числа заявок к кликам — показатель на клик. Несколько кликов одного человека допустимы. У inline_form нет cta_click. Для сравнения inline и modal используйте form_view, form_start, form_submit и lead_success по form_type. После ошибки возможна повторная попытка. Для причин отказа откройте form_error по error_type.
5. **Услуги.** Сравните service_open и lead_success по service_id, проверяйте cta_id результативной кнопки. Консультация видна по умолчанию, поэтому заявка из неё возможна без service_open. Для неё знаменатель по переключениям неполный. После изучения услуги заявка из шапки останется заявкой из шапки.
6. **Контент.** case_click по case_id показывает переходы, portfolio_open по portfolio_id — открытия, section_view по section_id — охват блока. Для видео сопоставьте video_engaged и video_start по video_id. Повторный просмотр тех же секунд и скачок перемотки не увеличивают охват. При уничтожении iframe накопление начинается заново. Если нет сообщений VK, сигналов о длительности или они слишком редкие, возможен недосчёт. Открытие превью само по себе ничего не подтверждает. Для контактов разделяйте contact и social, поскольку в кейсах есть ссылки на профили клиентов. Клик по ссылке не доказывает, что посетитель отправил сообщение.
7. **Ограничения.** Настройте вручную сегменты визитов с просмотром кейса или видео и достижением lead_success. Совместное присутствие двух событий не доказывает порядок или причинную связь. При нескольких действиях за визит значения разных ключей могут смешиваться в сегменте. Для точного сравнения используйте один составной cta_id нужной цели и сверяйте результат с записью заявки. Не суммируйте строки разных ключей как отдельные заявки. [Лимиты передачи](https://yandex.ru/support/metrica/ru/data/visit-params-data) составляют 8 КБ на запрос и 512 параметров на визит. Для длинных сессий возможна неполнота. Отказы от аналитики и блокировщики также снижают охват. Для оплат нужны серверная история статусов и отдельная интеграция офлайн-конверсий.

## 8. Аудит и приёмка

До доработки существовали 13 идентификаторов, ручные hit, согласие, ClientID, первая посадка, UTM, защита по lead_id и измерение уникальных интервалов VK. События формы содержали только form_id и при ошибке error_type. Кнопка не связывалась с заявкой. Не хватало расположений, категорий, путей назначения, позиций, глубины просмотра и разметки блоков портфолио.

Проверки в изолированном Chrome с локальным jr:analytics и подменой fetch на /api/leads. Настоящие заявки не отправлялись.

| Проверка | Результат |
|---|---|
| 21 адрес × 390×844 и 1440×900 | По одному hit при входе, проверены состав блоков, наличие форм и кнопок. На 404 только диалог. Публичный тег не загружался |
| Главная → услуги, шапка и мобильное меню | Сохранились пять UTM и первая страница. Разные ID у всех шести форматов |
| Обе формы на обеих ширинах | Проверены валидация, согласие заявки, неполное подтверждение, повтор, успех. Двойной submit не удвоил запрос. Повтор одного ID в разных формах не удвоил цель |
| Отказ, нет UTM, неизвестная метка | При отказе нет событий и атрибуции визита, обе формы работают. Прямой вход даёт direct. Имя блогера, название чата и метка не из схемы в цели не уходят: категория (job_chats, influencer, recommendation) или other_tagged; сами метки — в отчёте «Метки UTM». Значения полей в целях не найдены |
| Ответ после смены диалога | На десктопе отправка audit, закрытие, открытие strategy и поздний ответ 201 дали одну заявку audit |
| Контент на обеих ширинах | Карточки кейсов и практик, контакты футера, 404, четыре типа портфолио, прямые входы и назад/вперёд в «Визуале». У четвёртого поста две адаптивные копии, позиция учитывает одну работу |
| Реальный VK на обеих ширинах | Ролик -243850647_456239028 дал один старт и одно достижение на 75% на каждой ширине |
| Границы проверки | Проверены локальные вызовы. Кабинет, реальный ClientID, запись БД и оплаты требуют отдельного стенда. Сборка не запускалась |

## 9. Как анализировать серии и прямые входы

Сравните case_click с просмотрами URL кейса в отчёте страниц. У прямого входа есть hit с case_id без клика. Категории практики в case_click отличаются по case_category=practice. Для видео используйте video_start и video_engaged по portfolio_id. Просмотр постера в карусели не подтверждает воспроизведение.

Для одной серии отберите series_id. Сопоставьте количество portfolio_complete с portfolio_open только у многостраничных работ. Для поиска точек выхода сравните охват slide_index и slide_id, распределение depth_percent у portfolio_close. Глубина считается по уникальным кадрам за одно открытие. Быстрый переход к последнему кадру не означает просмотра промежуточных. Кадры могут идти в любом порядке. В отчёте нет персонального ID просмотра или точной последовательности действий. При завершении процесса браузера последнее событие может потеряться.

Видимость определяется по пересечению кадра с окном и областью прокрутки. Порог — 50% доступной площади в течение 500 мс с проверками примерно каждые 120 мс. Это техническая оценка показа. В одной ленте могут быть видны несколько фото. Учитываются финальные кадры сторис со ссылкой, исключены обложки, сравнение до/после и бэкстейдж вне ленты. Для одиночной работы достаточно portfolio_open. У встроенной Yoliba нет кнопки закрытия, сессия завершается при уходе со страницы. Смена диалога и повторное открытие начинают новый подсчёт. При отзыве согласия данные просмотра сбрасываются без отправки.

### Контракт контента и будущей CMS

- Выдавать постоянный публичный ID при создании. Допустимы латинские буквы, цифры, дефис и подчёркивание. Обязательность, уникальность и внешние ключи проверять до публикации. При копировании создавать новый ID, при переносе и редактировании сохранять прежний. Не использовать заголовок, slug, адрес, индекс и данные посетителей. Проект хранить отдельно и ссылаться на него из разных работ.
- BaseLayout получает pageId и pageType, путь берётся из шаблона без query и hash. ArticleLayout принимает articleId. Для CaseShell задать caseKey из KEY_CASES с caseId и projectId. Для раздела портфолио использовать pageType portfolio и ключ категории в data-practice. Менять маршруты независимо от ID.
- Смысловому блоку передать data-section-id, CaseBlock принимает sectionId. Ключи форматов в Formats постоянны. Кнопки используют contactTrigger(id, source, label, dialog), формы ContactForm принимают formId. Ключи блоков, форм и кнопок уникальны в пределах страницы. Итоговый cta_id включает page_id.
- Для work передавать постоянные тип, ID работы, проект, категорию и упорядоченные кадры. Серия определяется работой, порядок меняет только slide_index. CMS должна передавать кадры с явным id. Для существующих файлов при смене пути перенести запись в site/src/data/slide-ids.json с сохранением значения. Для новых без записи используется отпечаток содержимого из assets-optimized при запуске из site. До замены файла закрепить его ID в реестре. Одинаковым кадрам в одной серии нужны разные ID.
- VkVideo принимает portfolioId, projectId, category. В videos.json задавать portfolio_id с префиксом video_ и project_id независимо от embed и номера. Не переиспользовать ключи удалённых сущностей.
- Использовать существующие шаблоны, не добавлять reachGoal на каждую запись. Для новых типов проигрывателей потребуется привязка к реальным сигналам. Проверка и обновление справочника из корня при запущенном локальном сервере — `python3 tools/portfolio_inventory.py`. Ограничения и следующие проверки в [RESUME.md](RESUME.md).
