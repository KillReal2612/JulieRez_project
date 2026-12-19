<?php

declare(strict_types=1);

namespace App\Controller;

use App\Link\ShortLinkInput;
use App\Link\ShortLinkQuery;
use Symfony\Component\HttpFoundation\RedirectResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;

/**
 * julierez.ru/{slug} → 302 на страницу своего сайта с UTM-метками.
 * Короткие ссылки в корне (с 2026-12-19, по просьбе Юли): nginx отдаёт сюда только адреса, для которых нет страницы сайта.
 * Прежний вид julierez.ru/r/{slug} работает как раньше — такие ссылки уже опубликованы.
 * 302, а не 301: назначение можно поменять в админке, не меняя опубликованную ссылку, — браузер её не запомнит.
 * Location — относительный путь: редирект всегда остаётся на том же домене.
 * Метки попадают в адрес страницы до запуска счётчика Метрики, поэтому видны в отчёте «Метки UTM».
 */
final class ShortLinkController
{
    /**
     * Превью ссылок в мессенджерах (TelegramBot, vkShare, WhatsApp) и роботы — не переходы людей.
     * «Telegram» отдельно не ловим: встроенный браузер Telegram на Android пишет его в User-Agent.
     */
    private const BOTS = '/bot|crawl|spider|slurp|preview|facebookexternalhit|vkshare|whatsapp|slack|discord|curl|wget|python|okhttp|go-http|java\/|headless|lighthouse/i';

    public function __construct(private readonly ShortLinkQuery $links)
    {
    }

    #[Route('/r/{slug}', name: 'short_link', requirements: ['slug' => '[A-Za-z0-9-]{1,32}'], methods: ['GET', 'HEAD'])]
    #[Route('/{slug}', name: 'short_link_root', requirements: ['slug' => '[A-Za-z0-9-]{1,32}'], methods: ['GET', 'HEAD'], priority: -100)]
    public function __invoke(string $slug, Request $request): Response
    {
        $slug = strtolower($slug);
        if (!preg_match(ShortLinkInput::SLUG, $slug)) {
            return $this->notFound();
        }
        $userAgent = (string) $request->headers->get('User-Agent', '');
        $human = $request->isMethod('GET') && '' !== $userAgent && !preg_match(self::BOTS, $userAgent)
            && 'prefetch' !== strtolower((string) $request->headers->get('Sec-Purpose', $request->headers->get('Purpose', '')));

        $link = $this->links->resolve($slug, $human);
        if (null === $link) {
            return $this->notFound();
        }

        $response = new RedirectResponse($link['location'], 302);
        $response->headers->set('Cache-Control', 'no-store, private');
        $response->headers->set('X-Robots-Tag', 'noindex, nofollow');

        return $response;
    }

    /** nginx подменяет тело на страницу 404 сайта (fastcgi_intercept_errors в location /r/ и @shortlink). */
    private function notFound(): Response
    {
        return new Response('Not Found', 404, ['Content-Type' => 'text/plain; charset=utf-8', 'X-Robots-Tag' => 'noindex, nofollow', 'Cache-Control' => 'no-store']);
    }
}
