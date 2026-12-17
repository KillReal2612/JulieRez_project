# admin — Angular + Angular Material

Админка на `admin.julierez.ru`. Вход по логину и паролю, один раздел — «Заявки»: список с фильтром по статусу и поиском, карточка заявки со статусом и заметкой. Требования — `docs/HANDOFF.md` §11.3, п. 6. API — `api/README.md`, «Админка».

Angular 22, standalone-компоненты, сигналы, `rxResource`. Шрифт системный, внешних шрифтов и иконок нет: этого требуют CSP админки и правила по ПДн.

| Путь | Что |
|---|---|
| `src/app/pages/login` | вход; `?next=` — куда вернуться, `?expired=1` — сессия истекла |
| `src/app/pages/leads` | список: фильтр, поиск, страницы; состояние в адресе (`?status=&q=&page=`) |
| `src/app/pages/lead` | карточка: обращение, статус и заметка, откуда заявка, источник визита, согласие |
| `src/app/core` | сессия (`/api/admin/me`), guard и перехват 401, запросы, подписи статусов и услуг |

## Локальный запуск

```bash
cd api && php -S 127.0.0.1:8000 -t public          # API (см. api/README.md)
php bin/console app:admin:set-password <логин>      # один раз: пользователь в dev-базе
cd admin && npm ci && npm start                     # http://localhost:4200, /api → 127.0.0.1:8000 (proxy.conf.json)
```

Сборка для релиза — `npm run build` → `dist/admin/browser/`, её запускает `deploy/release.sh`.

## Безопасность

- Cookie сессии `jr_admin`: `HttpOnly`, `Secure`, `SameSite=Strict`, путь `/api/admin`. Из JS она недоступна.
- Сессия заканчивается после 30 минут без действий и через 12 часов после входа. Тогда API отвечает 401 и админка открывает страницу входа.
- После 5 неверных паролей за 15 минут вход блокируется (429). Изменяющие запросы принимаются только с Origin админки.
- nginx отдаёт админку со строгим CSP, `X-Robots-Tag: noindex` и `X-Frame-Options: DENY` (`deploy/nginx/julierez-admin-headers.conf`).
