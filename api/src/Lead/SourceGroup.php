<?php

declare(strict_types=1);

namespace App\Lead;

/**
 * Источник заявки по-человечески — для колонки и фильтра «Все источники» в админке.
 * Считается при записи из utm_source / utm_medium / referrer; сырые значения остаются в своих полях.
 * Схема меток Юли (2026-12-19): чаты вакансий — utm_medium=job_chat, блогеры — utm_medium=influencer_paid / influencer_free,
 * источник у них — название чата или имя блогера, поэтому группа берётся по каналу.
 * NULL — посетитель не дал согласие на аналитику, источника нет.
 * referral («Рекомендация») сайт не присваивает: его выбирают вручную в админке.
 */
final class SourceGroup
{
    public const LABELS = [
        'vk' => 'ВКонтакте',
        'telegram' => 'Telegram',
        'yandex' => 'Яндекс',
        'google' => 'Google',
        'avito' => 'Авито',
        'instagram' => 'Instagram',
        'hh' => 'HeadHunter',
        'dzen' => 'Дзен',
        'threads' => 'Threads',
        'job_chats' => 'Чаты вакансий',
        'influencer' => 'Блогеры',
        'referral' => 'Рекомендация',
        'other' => 'Другое',
        'direct' => 'Прямой заход',
    ];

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
    ];

    public static function classify(?string $source, ?string $utmSource, ?string $referrer, ?string $utmMedium = null): ?string
    {
        $medium = mb_strtolower(trim((string) $utmMedium));
        if ('job_chat' === $medium) {
            return 'job_chats';
        }
        if (str_starts_with($medium, 'influencer')) {
            return 'influencer';
        }
        if (null !== $utmSource && '' !== $utmSource) {
            return self::match(mb_strtolower(trim($utmSource)), self::TAGS);
        }
        if ('referral' === $source && null !== $referrer) {
            $host = strtolower((string) parse_url($referrer, \PHP_URL_HOST));

            return '' === $host ? 'other' : self::match($host, self::HOSTS);
        }

        return 'direct' === $source ? 'direct' : null;
    }

    /** @param array<string, string> $rules */
    private static function match(string $value, array $rules): string
    {
        foreach ($rules as $group => $pattern) {
            if (preg_match($pattern, $value)) {
                return $group;
            }
        }

        return 'other';
    }
}
