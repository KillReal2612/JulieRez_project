<?php

declare(strict_types=1);

namespace App\Link;

/**
 * Что сохраняем о переходе по короткой ссылке (App\Entity\ShortLinkClick): устройство, система, приложение, домен.
 * Сам User-Agent и IP не храним.
 */
final class ClickContext
{
    /** Встроенные браузеры приложений: признак в User-Agent → ключ. Порядок важен: Threads пишет и «Instagram». */
    private const APPS = [
        '/Barcelona/' => 'threads',
        '/Instagram/' => 'instagram',
        '/FBAN|FBAV|FB_IAB|FBIOS/' => 'facebook',
        '/musical_ly|BytedanceWebview|TikTok|trill_/i' => 'tiktok',
        '/Telegram/' => 'telegram',
        '/VKAndroidApp|vkclient|VKClient/' => 'vk',
        '/LinkedInApp/' => 'linkedin',
        '/Pinterest/' => 'pinterest',
        '/YaApp|YaSearchBrowser|YandexSearch/' => 'yandex',
    ];

    /** Узнанные домены в Referer → тот же ключ, что у приложения. Сравнение по концу домена (l.instagram.com). */
    private const HOSTS = [
        'instagram.com' => 'instagram',
        'threads.net' => 'threads',
        'threads.com' => 'threads',
        'facebook.com' => 'facebook',
        'tiktok.com' => 'tiktok',
        't.me' => 'telegram',
        'telegram.org' => 'telegram',
        'vk.com' => 'vk',
        'vk.ru' => 'vk',
        'linkedin.com' => 'linkedin',
        'lnkd.in' => 'linkedin',
        'pinterest.com' => 'pinterest',
        'youtube.com' => 'youtube',
        'youtu.be' => 'youtube',
        'hh.ru' => 'hh',
        'habr.com' => 'habr',
        'yandex.ru' => 'yandex',
        'ya.ru' => 'yandex',
        'google.com' => 'google',
        'google.ru' => 'google',
    ];

    /** @return array{device: string, os: ?string, app: ?string, ref_host: ?string} */
    public static function from(string $userAgent, ?string $referer): array
    {
        $host = self::host($referer);
        $app = null;
        foreach (self::APPS as $pattern => $key) {
            if (preg_match($pattern, $userAgent)) {
                $app = $key;
                break;
            }
        }
        if (null === $app && null !== $host) {
            foreach (self::HOSTS as $domain => $key) {
                if ($host === $domain || str_ends_with($host, '.'.$domain)) {
                    $app = $key;
                    break;
                }
            }
        }

        return ['device' => self::device($userAgent), 'os' => self::os($userAgent), 'app' => $app, 'ref_host' => $host];
    }

    private static function device(string $ua): string
    {
        // iPadOS по умолчанию представляется Mac'ом — такой iPad посчитается компьютером
        if (preg_match('/iPad|Tablet|PlayBook|Silk|Kindle/i', $ua) || (str_contains($ua, 'Android') && !str_contains($ua, 'Mobile'))) {
            return 'tablet';
        }

        return preg_match('/Mobi|iPhone|iPod|Android|Windows Phone/i', $ua) ? 'mobile' : 'desktop';
    }

    private static function os(string $ua): ?string
    {
        return match (true) {
            (bool) preg_match('/iPhone|iPad|iPod|CPU OS/', $ua) => 'ios',
            str_contains($ua, 'Android') => 'android',
            str_contains($ua, 'Windows') => 'windows',
            str_contains($ua, 'Mac OS X') || str_contains($ua, 'Macintosh') => 'macos',
            str_contains($ua, 'Linux') || str_contains($ua, 'CrOS') => 'linux',
            default => null,
        };
    }

    private static function host(?string $referer): ?string
    {
        $host = null === $referer || '' === $referer ? null : parse_url($referer, \PHP_URL_HOST);
        if (!\is_string($host) || '' === $host) {
            return null;
        }
        $host = strtolower(rtrim($host, '.'));
        if (str_starts_with($host, 'www.')) {
            $host = substr($host, 4);
        }

        return preg_match('/^[a-z0-9.-]{1,100}$/', $host) ? $host : null;
    }
}
