<?php

declare(strict_types=1);

namespace App\Lead;

/**
 * Источник заявки по-человечески — для колонки и фильтра «Все источники» в админке.
 * Считается при записи из utm_source / referrer; сырые значения остаются в своих полях.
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
    ];

    public static function classify(?string $source, ?string $utmSource, ?string $referrer): ?string
    {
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
