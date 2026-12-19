<?php

declare(strict_types=1);

namespace App\Lead;

/**
 * Источник заявки по-человечески — для колонки, фильтра «Все источники» и формы в админке.
 * Считается при записи из utm_source / utm_medium / referrer; сырые значения остаются в своих полях.
 *
 * Значение — группа или «группа:метка»:
 * - площадки (telegram, instagram, tiktok, email, offline…) — просто группа, utm_source у них одинаковый;
 * - чаты вакансий (utm_medium=job_chat), блогеры (utm_medium=influencer_*), рекомендации (utm_medium=referral)
 *   и прочие метки — «группа:utm_source»: job_chats:mari_vacancies, influencer:danya_volk, other:rutube.
 *   Так новый источник из «UTM и ссылки» сразу виден в заявках отдельной строкой, без правки кода.
 * NULL — посетитель не дал согласие на аналитику, источника нет.
 * Схема меток — 2026-12-19, Google-таблица «UTM-метки [julierez]».
 */
final class SourceGroup
{
    public const LABELS = [
        'telegram' => 'Telegram',
        'threads' => 'Threads',
        'instagram' => 'Instagram',
        'vk' => 'ВКонтакте',
        'dzen' => 'Дзен',
        'tiktok' => 'TikTok',
        'youtube' => 'YouTube',
        'max' => 'Max',
        'pinterest' => 'Pinterest',
        'hh' => 'HeadHunter',
        'avito' => 'Авито',
        'job_chats' => 'Чаты вакансий',
        'influencer' => 'Блогеры',
        'yandex' => 'Яндекс',
        'google' => 'Google',
        'email' => 'Email',
        'offline' => 'Офлайн',
        'referral' => 'Рекомендация',
        'other' => 'Другое',
        'direct' => 'Прямой заход',
    ];

    /** Группы, у которых после «:» — конкретный чат, блогер, рекомендатель или метка. */
    public const DETAILED = ['job_chats', 'influencer', 'referral', 'other'];

    /** utm_source после «:» — как пишем метки: латиница, цифры, «_», «-», «.». */
    private const DETAIL = '/^[a-z0-9][a-z0-9_.\-]{0,47}$/';

    private const TAGS = [
        'vk' => '/^(vk|vkontakte|vk\.com|vk_?ads|вк)/u',
        'telegram' => '/^(tg|telegram|t\.me)/u',
        'dzen' => '/^(dzen|zen)\b/u',
        'yandex' => '/^(yandex|ya|yd|direct_yandex|yandex_direct)/u',
        'google' => '/^(google|gads|adwords)/u',
        'avito' => '/^avito/u',
        'instagram' => '/^(instagram|insta|ig)\b/u',
        'hh' => '/^(hh|headhunter)\b/u',
        'threads' => '/^threads\b/u',
        'tiktok' => '/^(tiktok|tik_tok)\b/u',
        'youtube' => '/^(youtube|yt)\b/u',
        'max' => '/^max(_messenger)?$/u',
        'pinterest' => '/^pinterest\b/u',
        'email' => '/^(email|e_?mail|newsletter)\b/u',
        'offline' => '/^(offline|qr)\b/u',
    ];

    private const HOSTS = [
        'vk' => '/(^|\.)vk\.(com|ru)$/',
        'telegram' => '/(^|\.)(t\.me|telegram\.(org|me))$/',
        'dzen' => '/(^|\.)dzen\.ru$/',
        'yandex' => '/(^|\.)(yandex\.[a-z.]+|ya\.ru)$/',
        'google' => '/(^|\.)google\.[a-z.]+$/',
        'avito' => '/(^|\.)avito\.ru$/',
        'instagram' => '/(^|\.)instagram\.com$/',
        'hh' => '/(^|\.)hh\.ru$/',
        'threads' => '/(^|\.)threads\.(net|com)$/',
        'tiktok' => '/(^|\.)tiktok\.com$/',
        'youtube' => '/(^|\.)(youtube\.com|youtu\.be)$/',
        'max' => '/(^|\.)max\.ru$/',
        'pinterest' => '/(^|\.)pinterest\.[a-z.]+$/',
    ];

    public static function classify(?string $source, ?string $utmSource, ?string $referrer, ?string $utmMedium = null): ?string
    {
        $medium = mb_strtolower(trim((string) $utmMedium));
        $tag = mb_strtolower(trim((string) $utmSource));
        if ('job_chat' === $medium) {
            return self::detailed('job_chats', $tag);
        }
        if (str_starts_with($medium, 'influencer')) {
            return self::detailed('influencer', $tag);
        }
        if ('referral' === $medium) {
            return self::detailed('referral', $tag);
        }
        if ('' !== $tag) {
            return self::match($tag, self::TAGS) ?? self::detailed('other', $tag);
        }
        if ('referral' === $source && null !== $referrer) {
            $host = strtolower((string) parse_url($referrer, \PHP_URL_HOST));

            return '' === $host ? 'other' : self::match($host, self::HOSTS) ?? 'other';
        }

        return 'direct' === $source ? 'direct' : null;
    }

    /** Ключ, который можно сохранить или отфильтровать: группа или «группа:метка». */
    public static function isValid(string $key): bool
    {
        [$group, $detail] = self::split($key);

        return isset(self::LABELS[$group]) && (null === $detail || (\in_array($group, self::DETAILED, true) && 1 === preg_match(self::DETAIL, $detail)));
    }

    /** @return array{0: string, 1: ?string} группа и метка после «:» */
    public static function split(string $key): array
    {
        $parts = explode(':', $key, 2);

        return [$parts[0], $parts[1] ?? null];
    }

    /** «Блогеры · danya_volk» — для CSV; админка подставляет названия из схемы меток. */
    public static function label(?string $key): string
    {
        if (null === $key) {
            return 'Нет данных';
        }
        [$group, $detail] = self::split($key);
        $label = self::LABELS[$group] ?? $group;

        return null === $detail ? $label : $label.' · '.$detail;
    }

    private static function detailed(string $group, string $tag): string
    {
        return '' !== $tag && preg_match(self::DETAIL, $tag) ? $group.':'.$tag : $group;
    }

    /** @param array<string, string> $rules */
    private static function match(string $value, array $rules): ?string
    {
        foreach ($rules as $group => $pattern) {
            if (preg_match($pattern, $value)) {
                return $group;
            }
        }

        return null;
    }
}
