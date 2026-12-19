<?php

declare(strict_types=1);

namespace App\Link;

/**
 * Поля короткой ссылки из админки: POST /api/admin/links и PATCH /api/admin/links/{id}.
 * Назначение принимается путём (/services) или полным адресом своего сайта (https://julierez.ru/services);
 * чужой домен, протокол кроме http(s) и метки utm_* в самом адресе — ошибка.
 */
final class ShortLinkInput
{
    public const UTM = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
    public const REQUIRED_UTM = ['utm_source', 'utm_medium', 'utm_campaign'];
    public const FIELDS = ['name', 'target', 'slug', 'active', ...self::UTM];

    public const SLUG = '/^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/';
    /**
     * Короткие ссылки живут прямо в корне (julierez.ru/mari), а nginx сперва ищет страницу сайта:
     * идентификатор, совпадающий с адресом страницы или служебным путём, никогда не сработал бы.
     * Новая страница в корне сайта — добавить её сюда.
     */
    public const RESERVED = [
        'index', 'about', 'approach', 'cases', 'practice', 'privacy', 'services', '404',
        'sitemap', 'robots', 'og', 'api', 'admin', 'r', 'favicon', 'icon',
    ];
    private const HOSTS = ['julierez.ru', 'www.julierez.ru'];
    private const NAME_MAX = 120;
    private const TARGET_MAX = 500;
    private const UTM_MAX = 100;

    /**
     * Только переданные поля; при создании обязательны название, назначение и три основные метки.
     * Пустой slug при создании — сгенерировать на сервере (в полях его не будет).
     *
     * @param array<string, mixed> $data
     *
     * @return array{0: array<string, mixed>, 1: array<string, string>} [поля, ошибки]
     */
    public static function parse(array $data, bool $create): array
    {
        $fields = $errors = [];

        if ($create || \array_key_exists('name', $data)) {
            $name = self::line($data['name'] ?? null);
            if (null === $name || '' === $name) {
                $errors['name'] = null === $name ? 'invalid' : 'required';
            } elseif (mb_strlen($name) > self::NAME_MAX) {
                $errors['name'] = 'too_long';
            }
            $fields['name'] = $name;
        }

        if ($create || \array_key_exists('target', $data)) {
            [$target, $error] = self::target($data['target'] ?? null);
            if (null !== $error) {
                $errors['target'] = $error;
            }
            $fields['target'] = $target;
        }

        foreach (self::UTM as $key) {
            if (!$create && !\array_key_exists($key, $data)) {
                continue;
            }
            $value = self::line($data[$key] ?? '');
            if (null === $value) {
                $errors[$key] = 'invalid';
            } elseif ('' === $value) {
                if (\in_array($key, self::REQUIRED_UTM, true)) {
                    $errors[$key] = 'required';
                }
                $value = null;
            } elseif (mb_strlen($value) > self::UTM_MAX) {
                $errors[$key] = 'too_long';
            }
            $fields[$key] = $value;
        }

        if (\array_key_exists('slug', $data)) {
            $slug = self::line($data['slug']);
            if (null === $slug) {
                $errors['slug'] = 'invalid';
            } elseif ('' !== $slug) {
                $slug = mb_strtolower($slug);
                if (!preg_match(self::SLUG, $slug)) {
                    $errors['slug'] = 'invalid';
                } elseif ($create && \in_array($slug, self::RESERVED, true)) {
                    $errors['slug'] = 'reserved';
                }
                $fields['slug'] = $slug;
            } elseif (!$create) {
                $errors['slug'] = 'required';
            }
        }

        if (\array_key_exists('active', $data)) {
            if (!\is_bool($data['active'])) {
                $errors['active'] = 'invalid';
            }
            $fields['active'] = $data['active'];
        }

        return [$fields, $errors];
    }

    /**
     * Путь на своём сайте без UTM: /, /services, /cases/foo?x=1#top.
     * .html и завершающий слэш убираются — nginx всё равно отвечал бы на них 301.
     *
     * @return array{0: ?string, 1: ?string} [путь, ошибка]
     */
    public static function target(mixed $value): array
    {
        $raw = self::line($value);
        if (null === $raw) {
            return [null, 'invalid'];
        }
        if ('' === $raw) {
            return [null, 'required'];
        }
        if (preg_match('/\s/u', $raw)) {
            return [null, 'invalid'];
        }
        if (!str_starts_with($raw, '/')) {
            $raw = preg_match('#^[a-z][a-z0-9+.-]*:#i', $raw) ? $raw : 'https://'.$raw;
        } elseif (str_starts_with($raw, '//') || str_starts_with($raw, '/\\')) {
            return [null, 'foreign_host'];
        }
        $url = parse_url(str_starts_with($raw, '/') ? 'https://julierez.ru'.$raw : $raw);
        if (false === $url || isset($url['user']) || isset($url['pass']) || isset($url['port'])) {
            return [null, 'invalid'];
        }
        if (!\in_array(strtolower($url['scheme'] ?? ''), ['http', 'https'], true)) {
            return [null, 'invalid'];
        }
        if (!\in_array(strtolower($url['host'] ?? ''), self::HOSTS, true)) {
            return [null, 'foreign_host'];
        }

        $path = $url['path'] ?? '/';
        if (str_contains($path, '\\') || str_contains($path, '//') || preg_match('#(^|/)\.\.?(/|$)#', $path)) {
            return [null, 'invalid'];
        }
        $path = preg_replace('#\.html$#', '', $path);
        $path = '/' === $path ? '/' : (rtrim($path, '/') ?: '/');
        if ('/index' === $path) {
            $path = '/';
        }

        $query = '';
        if (isset($url['query']) && '' !== $url['query']) {
            parse_str($url['query'], $params);
            foreach (array_keys($params) as $key) {
                if (str_starts_with(strtolower((string) $key), 'utm_')) {
                    return [null, 'utm_in_target'];
                }
            }
            $query = '?'.$url['query'];
        }
        $fragment = isset($url['fragment']) && '' !== $url['fragment'] ? '#'.$url['fragment'] : '';

        $target = $path.$query.$fragment;
        if (\strlen($target) > self::TARGET_MAX) {
            return [null, 'too_long'];
        }

        return [$target, null];
    }

    /** Строка без управляющих символов, обрезанная по краям; null — не строка или есть управляющие символы. */
    private static function line(mixed $value): ?string
    {
        if (null === $value) {
            return '';
        }
        if (!\is_string($value) || preg_match('/[\x00-\x1F\x7F]/u', $value) || !mb_check_encoding($value, 'UTF-8')) {
            return null;
        }

        return trim($value);
    }
}
