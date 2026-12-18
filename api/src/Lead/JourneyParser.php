<?php

declare(strict_types=1);

namespace App\Lead;

/**
 * Путь до заявки из site/src/scripts/analytics/journey.ts — только при согласии на аналитику
 * (политика, п. 2.3, 7.3). Недоверенные данные: шаг с неизвестным типом, битым путём или временем
 * отбрасывается целиком, лишнее поле — обнуляется. Заявку битый путь не ломает.
 *
 * Время шага приходит как `ago` — секунды до отправки (часы браузера не участвуют),
 * абсолютное время считает LeadWriter от момента записи.
 */
final class JourneyParser
{
    public const MAX_STEPS = 100;
    public const MAX_AGO = 86400;

    public const TYPES = ['page', 'work', 'video', 'cta', 'service', 'contact'];

    private const PATH = '#^/[A-Za-z0-9/_.~%-]{0,254}$#';
    private const ID = '/^[A-Za-z0-9_-]{1,128}$/';

    /** @return list<array{ago: int, type: string, path: string, title?: string, id?: string, kind?: string, slides?: string, percent?: int}> */
    public function parse(mixed $raw): array
    {
        if (!\is_array($raw) || !array_is_list($raw)) {
            return [];
        }
        // Первый шаг — вход на сайт, остальное — последние шаги перед заявкой.
        if (\count($raw) > self::MAX_STEPS) {
            $raw = [$raw[0], ...\array_slice($raw, -(self::MAX_STEPS - 1))];
        }

        $steps = [];
        foreach ($raw as $item) {
            if (null !== $step = $this->step($item)) {
                $steps[] = $step;
            }
        }

        return $steps;
    }

    private function step(mixed $item): ?array
    {
        if (!\is_array($item)) {
            return null;
        }
        $type = $item['type'] ?? null;
        $ago = $item['ago'] ?? null;
        $path = $item['path'] ?? null;
        if (!\in_array($type, self::TYPES, true) || !\is_int($ago) || $ago < 0 || $ago > self::MAX_AGO
            || !\is_string($path) || !preg_match(self::PATH, $path)) {
            return null;
        }

        $step = ['ago' => $ago, 'type' => $type, 'path' => $path];
        if (null !== $title = $this->title($item['title'] ?? null)) {
            $step['title'] = $title;
        }
        foreach (['id', 'kind'] as $field) {
            if (\is_string($item[$field] ?? null) && preg_match(self::ID, $item[$field])) {
                $step[$field] = $item[$field];
            }
        }
        if (\is_string($item['slides'] ?? null) && preg_match('/^[01]{1,200}$/', $item['slides'])) {
            $step['slides'] = $item['slides'];
        }
        if (\is_int($item['percent'] ?? null) && $item['percent'] >= 0 && $item['percent'] <= 100) {
            $step['percent'] = $item['percent'];
        }

        return $step;
    }

    private function title(mixed $value): ?string
    {
        if (!\is_string($value)) {
            return null;
        }
        $value = trim((string) preg_replace(['/[\x00-\x1F\x7F]/u', '/\s+/u'], ' ', $value));

        return '' === $value ? null : mb_substr($value, 0, 120);
    }
}
