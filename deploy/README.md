# deploy — выкладка на Selectel без Docker

Схема (`docs/HANDOFF.md` §11.4): всё собирается **на своём компьютере** и коммитится в orphan-ветку `release`. Сервер забирает её через `git fetch` + `git reset --hard`. На сервере ничего не собирается: нет Node и Composer.

```
свой компьютер                          GitHub                    VPS Selectel
deploy/release.sh --push  ───────────►  ветка release  ◄───────  deploy/server/deploy.sh
  npm run build → site/, ng build → admin/                         git reset --hard origin/release
  composer install --no-dev → api/vendor                           миграции, cache:clear
```

| Файл | Где работает | Назначение |
|---|---|---|
| `release.sh` | свой компьютер | сборка сайта и API → коммит в `release`, `--push` — отправка |
| `server/deploy.sh` | сервер | выкладка свежего `release` или откат на коммит |
| `server/backup.sh` | сервер, cron | ежедневный `pg_dump`, хранение 14 дней, копия в Object Storage |
| `nginx/julierez.ru.conf` | `/etc/nginx/sites-available/` | сайт (редиректы SEO_SPEC §1.4, кэш, `/api/` → php-fpm) и `admin.julierez.ru` (SPA + `/api/admin/`) |
| `nginx/julierez-headers.conf`, `nginx/julierez-admin-headers.conf`, `nginx/julierez-ssl.conf` | `/etc/nginx/snippets/` | заголовки сайта; заголовки админки (CSP, noindex, DENY); сертификат |
| `php-fpm/julierez.conf` | `/etc/php/8.5/fpm/pool.d/` | пул `ondemand`, до 4 процессов |
| `postgresql/julierez.conf` | `/etc/postgresql/18/main/conf.d/` | память под 2 ГБ RAM, UTC |

## Сервер

Облачный сервер Selectel (Shared Line) на Ubuntu 26.04 LTS: 2 vCPU 20 %, 2 ГБ RAM, 20 ГБ «Базовый SSD», прямой публичный IP без роутера — около 1 500 ₽/мес (декабрь 2026). Из apt: PHP 8.5, PostgreSQL 18, nginx 1.28. Стек занимает около 500 МБ RAM. Docker не используется.

Раскладка:

```
/srv/julierez/app        клон ветки release (site/, admin/, api/, deploy/, RELEASE)
/srv/julierez/shared     api.env.local — секреты API (600), вне git
/srv/julierez/backups    дампы БД (700)
```

## Первая установка

Команды от `root` или через `sudo`. `<...>` — подставить своё.

**1. Система и пакеты**

```bash
apt update && apt full-upgrade -y
apt install -y nginx postgresql php8.5-fpm php8.5-cli php8.5-pgsql php8.5-intl php8.5-mbstring php8.5-xml \
               certbot git rsync ufw unattended-upgrades rclone
# swap 1 ГБ — страховка от OOM
fallocate -l 1G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
ufw allow OpenSSH && ufw allow 'Nginx Full' && ufw --force enable
# до настройки сайта стандартную страницу nginx не показываем
rm -f /etc/nginx/sites-enabled/default && systemctl stop nginx
```

SSH: вход только по ключу (`PasswordAuthentication no` в `/etc/ssh/sshd_config.d/`).

Журналы — не дольше 14 дней (в них IP посетителей): текущий файл + 13 суточных архивов, журнал systemd — 14 дней.

```bash
sed -i 's/^\(\s*\)rotate 14$/\1rotate 13/' /etc/logrotate.d/nginx
sed -i 's/^\(\s*\)rotate 12$/\1rotate 13/; s/^\(\s*\)weekly$/\1daily/' /etc/logrotate.d/php8.5-fpm
sed -i 's/^\(\s*\)rotate 4$/\1rotate 13/; s/^\(\s*\)weekly$/\1daily/' /etc/logrotate.d/rsyslog
install -d /etc/systemd/journald.conf.d
printf '[Journal]\nMaxRetentionSec=14day\nSystemMaxUse=200M\n' > /etc/systemd/journald.conf.d/julierez.conf
systemctl restart systemd-journald
```

**2. Пользователь и каталоги**

```bash
useradd --system --create-home --home-dir /srv/julierez --shell /bin/bash julierez
chmod 755 /srv/julierez                        # nginx читает /srv/julierez/app/site
install -d -o julierez -g julierez -m 700 /srv/julierez/shared /srv/julierez/backups
install -d -o julierez -g julierez -m 755 /srv/julierez/links   # маркеры коротких ссылок: пишет API, читает nginx
# ключ для своего входа: в /srv/julierez/.ssh/authorized_keys
```

**3. Доступ к GitHub (только чтение)**

```bash
sudo -u julierez ssh-keygen -t ed25519 -N '' -f /srv/julierez/.ssh/github_deploy
cat /srv/julierez/.ssh/github_deploy.pub
```

Добавить ключ в GitHub: репозиторий → Settings → Deploy keys, **без** Allow write access. Затем:

```bash
sudo -u julierez tee /srv/julierez/.ssh/config >/dev/null <<'EOF'
Host github.com
  IdentityFile ~/.ssh/github_deploy
  IdentitiesOnly yes
EOF
sudo -u julierez git clone --single-branch -b release git@github.com:KillReal2612/JulieRez_project.git /srv/julierez/app
```

Ветка `release` должна уже существовать: перед этим шагом один раз выполнить `deploy/release.sh --push` на своём компьютере.

**4. PostgreSQL**

```bash
cp /srv/julierez/app/deploy/postgresql/julierez.conf /etc/postgresql/18/main/conf.d/
systemctl restart postgresql
sudo -u postgres createuser julierez --pwprompt     # пароль → DATABASE_URL ниже
sudo -u postgres createdb -O julierez julierez
```

Сайт подключается по паролю через `127.0.0.1`. `backup.sh` заходит через сокет без пароля (peer: системный пользователь `julierez` = роль `julierez`).

**5. Секреты API**

```bash
sudo -u julierez tee /srv/julierez/shared/api.env.local >/dev/null <<'EOF'
APP_ENV=prod
APP_SECRET=<openssl rand -hex 32>
DATABASE_URL="postgresql://julierez:<пароль>@127.0.0.1:5432/julierez?serverVersion=18&charset=utf8"
SITE_ORIGIN=https://julierez.ru
ALLOWED_ORIGINS=https://julierez.ru
ADMIN_ORIGINS=https://admin.julierez.ru
CONSENT_VERSION=2026-12-18
EOF
chmod 600 /srv/julierez/shared/api.env.local
```

Все переменные описаны в `api/.env.example`. `CONSENT_VERSION` меняется вместе с датой редакции политики (`api/README.md`).

**6. php-fpm**

```bash
cp /srv/julierez/app/deploy/php-fpm/julierez.conf /etc/php/8.5/fpm/pool.d/
mv /etc/php/8.5/fpm/pool.d/www.conf /etc/php/8.5/fpm/pool.d/www.conf.disabled
php-fpm8.5 -t && systemctl restart php8.5-fpm
```

**7. Первая выкладка и пользователь админки**

```bash
sudo -u julierez /srv/julierez/app/deploy/server/deploy.sh
sudo -u julierez php /srv/julierez/app/api/bin/console app:admin:set-password julia   # пароль ≥ 16 символов, вводится скрыто
```

Та же команда меняет пароль. Регистрации и восстановления пароля через веб нет.

**8. HTTPS и nginx.** Сертификат выпускается, когда A-записи `julierez.ru`, `www.julierez.ru` и `admin.julierez.ru` указывают на сервер. Это и есть момент запуска, без согласования с Юлией не делать.

```bash
# 8.1 выпуск: nginx освобождает порт 80 на минуту
systemctl stop nginx
certbot certonly --standalone --cert-name julierez.ru -d julierez.ru -d www.julierez.ru -d admin.julierez.ru -m <почта> --agree-tos -n
# 8.2 конфиги
install -d /var/www/letsencrypt
cp /srv/julierez/app/deploy/nginx/julierez-{headers,admin-headers,ssl}.conf /etc/nginx/snippets/
cp /srv/julierez/app/deploy/nginx/julierez.ru.conf /etc/nginx/sites-available/
ln -s /etc/nginx/sites-available/julierez.ru.conf /etc/nginx/sites-enabled/
rm /etc/nginx/sites-enabled/default
nginx -t && systemctl start nginx
# 8.3 продление без остановки nginx + перезагрузка после продления
certbot reconfigure --cert-name julierez.ru --webroot --webroot-path /var/www/letsencrypt
printf '#!/bin/sh\nsystemctl reload nginx\n' > /etc/letsencrypt/renewal-hooks/deploy/reload-nginx
chmod +x /etc/letsencrypt/renewal-hooks/deploy/reload-nginx
certbot renew --dry-run
```

Если до запуска нужен тестовый стенд, понадобится отдельный поддомен со своим блоком `server`, Basic Auth и `X-Robots-Tag: noindex` (SEO_SPEC §5.1). Добавим его, когда понадобится.

**9. Бэкапы**

```bash
sudo -u julierez crontab -e
# RCLONE_REMOTE=selectel:julierez-backups      ← после `rclone config` (S3 Selectel); без него дампы только локальные
# 30 3 * * * /srv/julierez/app/deploy/server/backup.sh >> /srv/julierez/backups/backup.log 2>&1
```

Вручную `backup.sh` запускать из каталога, доступного пользователю `julierez` (`cd /srv/julierez`), иначе `find` споткнётся о `/root`.

**10. Уведомления о заявках на почту**

В `/srv/julierez/shared/api.env.local` (значения не коммитить; пароль — «пароль приложения» Яндекса, не основной):

```bash
MAILER_DSN=smtp://<ящик>%40yandex.ru:<пароль приложения>@smtp.yandex.ru:465
NOTIFY_EMAIL_FROM=<ящик>@yandex.ru
NOTIFY_EMAIL_TO=<получатель>[,<второй>]
```

Досылка того, что не ушло сразу, — cron пользователя `julierez`:

```bash
*/5 * * * * cd /srv/julierez/app && php api/bin/console app:notify:send >> /srv/julierez/backups/notify.log 2>&1
```

Проверка: `sudo -u julierez psql -d julierez -c 'select id, lead_id, sent_at, attempts, last_error from notification_outbox order by id desc limit 5'`.

В дампах есть персональные данные. Хранить их не дольше 14 дней (`BACKUP_KEEP_DAYS`) и только в российском хранилище. Восстановление: `pg_restore --clean --no-owner -d julierez <файл.dump>`.

## Выкладка

На своём компьютере, из закоммиченного состояния:

```bash
deploy/release.sh --push
```

На сервере:

```bash
ssh julierez@<сервер> /srv/julierez/app/deploy/server/deploy.sh
```

`deploy.sh` делает `git fetch` и `reset --hard origin/release`, подключает `api.env.local`, применяет миграции, `cache:clear` и пересобирает маркеры коротких ссылок (`app:links:sync`). Если изменились конфиги в `deploy/nginx`, `deploy/php-fpm` или `deploy/postgresql`, скрипт напишет об этом. Их нужно скопировать вручную (см. «Конфиги»).

**Откат:** `deploy.sh <коммит ветки release>` (список — `git log --oneline origin/release`). Код и сайт вернутся, схема БД — нет. Поэтому миграции пишем только добавляющими: новые таблицы и nullable-колонки, без удаления и переименования в том же релизе.

## Конфиги

Конфиги в `/etc` — копии, а не симлинки. Их читают nginx, php-fpm и PostgreSQL от root, поэтому файлы не должны быть доступны на запись пользователю `julierez`. После изменения в `deploy/`:

```bash
cp /srv/julierez/app/deploy/nginx/julierez.ru.conf /etc/nginx/sites-available/   # и snippets/*
nginx -t && systemctl reload nginx
cp /srv/julierez/app/deploy/php-fpm/julierez.conf /etc/php/8.5/fpm/pool.d/ && php-fpm8.5 -t && systemctl reload php8.5-fpm
cp /srv/julierez/app/deploy/postgresql/julierez.conf /etc/postgresql/18/main/conf.d/ && systemctl restart postgresql
```

## Короткие ссылки и боты

Короткие ссылки живут в корне (`julierez.ru/inst`). Чтобы сканеры (`/wp-login`, `/phpmyadmin`…) не доходили до PHP и базы, nginx пускает адрес в API, только если есть пустой файл `/srv/julierez/links/<slug>`. Файлы ведёт API: создаёт при создании ссылки в админке, `app:links:sync` пересобирает каталог из базы при каждой выкладке. В `api.env.local`: `SHORTLINK_MARKERS_DIR=/srv/julierez/links`. Сверх 10 запросов в секунду с одного IP на короткие ссылки — 429.

Занятые сайтом имена (страницы, папки и файлы корня `site/`) админка не выдаёт сама — ручного списка нет. Прежний вид `/r/<slug>` — 301 на `/<slug>` в nginx; блок можно удалить, когда старые адреса заменят в профилях.

## Проверка после запуска (SEO_SPEC §7.2)

```bash
curl -sI http://julierez.ru/services        # 301 → https://julierez.ru/services
curl -sI https://julierez.ru/<slug>          # 302 → /страница?utm_… (короткая ссылка из админки), неизвестная — 404 сайта из nginx
curl -sI https://julierez.ru/r/<slug>        # 301 → /<slug> (прежний вид ссылок, уже опубликованные)
curl -sI https://julierez.ru/wp-login        # 404 из nginx, в журнале php-fpm запроса нет
curl -sI https://www.julierez.ru/           # 301 → https://julierez.ru/
curl -sI https://julierez.ru/services/      # 301 → /services
curl -sI https://julierez.ru/services.html  # 301 → /services
curl -sI https://julierez.ru/practice       # 301 → /approach#practice
curl -sI https://julierez.ru/no-such-page   # 404, страница с котятами
curl -sI https://julierez.ru/_astro/<файл>  # Cache-Control: immutable
curl -s -X POST https://julierez.ru/api/leads -H 'Content-Type: application/json' -d '{"name":'   # 400 invalid_json
curl -sI https://julierez.ru/api/admin/me        # 404: API админки только на поддомене
curl -sI https://admin.julierez.ru/leads         # 200, Content-Security-Policy, X-Robots-Tag: noindex
curl -s https://admin.julierez.ru/api/admin/me   # 401 unauthorized
```

Заявку через форму на боевом сайте отправлять только по согласованию: она попадёт в базу как настоящая.

## Ветка release

- `admin/` — сборка Angular для `admin.julierez.ru`. Её API (`/api/admin/`) отвечает только на поддомене, на основном домене — 404.
- Ветка orphan, без общей истории с `main`. В ней только `site/`, `admin/`, `api/` (с `vendor/`, без `tests/`), `deploy/` и `RELEASE` (коммит `main`). Исходных картинок, `docs/` и `tools/` там нет.
- Коммит создаётся, только если файлы изменились. Неизменённые картинки git хранит один раз, поэтому ветка растёт только на изменённые файлы.
- Если ветка разрослась, её можно пересоздать с одним коммитом и отправить с `--force`. На сервере после этого выполнить `git fetch && git reset --hard origin/release`.
- Секретов в ветке нет. `api/.env` на сервере копируется из `.env.example`, боевые значения задаёт `shared/api.env.local`.
