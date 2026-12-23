<?php

declare(strict_types=1);

namespace App\Link;

use Doctrine\DBAL\ArrayParameterType;
use Doctrine\DBAL\Connection;
use Doctrine\DBAL\ParameterType;

/**
 * Графики кликов по коротким ссылкам (раздел «UTM и ссылки»): по одной ссылке или по всем сразу.
 * Даты и часы — московские, как в остальной админке.
 */
final class ClickStats
{
    public const TZ = 'Europe/Moscow';
    public const STEPS = ['hour', 'day', 'week'];
    /** Сколько последних кликов отдаём сразу; дальше — страницами по кнопке «Показать ещё». */
    public const RECENT = 20;

    /** Сколько столбиков максимум: часы — до 7 дней, дни — до 400 дней, недели — без ограничения. */
    private const MAX_DAYS = ['hour' => 7, 'day' => 400];

    public function __construct(private readonly Connection $db)
    {
    }

    /** Первый день с записанными кликами (Москва) или null. */
    public function firstDay(?int $linkId): ?\DateTimeImmutable
    {
        [$where, $params, $types] = $this->scope($linkId);
        $first = $this->db->fetchOne("SELECT min(clicked_at) FROM short_link_click c WHERE $where", $params, $types);

        return null === $first || false === $first
            ? null
            : (new \DateTimeImmutable((string) $first))->setTimezone(new \DateTimeZone(self::TZ))->setTime(0, 0);
    }

    /** Шаг по умолчанию для периода: один день — по часам, до ~3 месяцев — по дням, дальше — по неделям. */
    public static function defaultStep(\DateTimeImmutable $from, \DateTimeImmutable $to): string
    {
        $days = self::days($from, $to);

        return 1 === $days ? 'hour' : ($days <= 92 ? 'day' : 'week');
    }

    public static function stepFits(string $step, \DateTimeImmutable $from, \DateTimeImmutable $to): bool
    {
        return !isset(self::MAX_DAYS[$step]) || self::days($from, $to) <= self::MAX_DAYS[$step];
    }

    /**
     * @param \DateTimeImmutable $from первый день периода, 00:00 по Москве
     * @param \DateTimeImmutable $to   последний день периода, 00:00 по Москве (включительно)
     *
     * @return array<string, mixed>
     */
    public function stats(?int $linkId, \DateTimeImmutable $from, \DateTimeImmutable $to, string $step): array
    {
        [$where, $params, $types] = $this->scope($linkId);
        $where .= ' AND c.clicked_at >= ? AND c.clicked_at < ?';
        $params[] = $from->format('Y-m-d H:i:sP');
        $params[] = $to->modify('+1 day')->format('Y-m-d H:i:sP');
        $tz = $this->db->quote(self::TZ);

        $buckets = [];
        foreach ($this->db->fetchAllAssociative(
            "SELECT to_char(date_trunc('$step', c.clicked_at AT TIME ZONE $tz), 'YYYY-MM-DD\"T\"HH24:MI') AS at, count(*) AS n
             FROM short_link_click c WHERE $where GROUP BY 1",
            $params,
            $types,
        ) as $row) {
            $buckets[$row['at']] = (int) $row['n'];
        }

        $series = [];
        $cursor = 'week' === $step ? $from->modify('monday this week') : $from;
        $end = $to->modify('+1 day');
        $format = 'hour' === $step ? 'Y-m-d\TH:i' : 'Y-m-d';
        $interval = '+1 '.$step;
        while ($cursor < $end) {
            $series[] = ['at' => $cursor->format($format), 'clicks' => $buckets[$cursor->format('Y-m-d\TH:i')] ?? 0];
            $cursor = $cursor->modify($interval);
        }

        $breakdown = fn (string $column, int $limit = 20): array => array_map(
            static fn (array $row): array => ['key' => $row['k'], 'clicks' => (int) $row['n']],
            $this->db->fetchAllAssociative(
                "SELECT $column AS k, count(*) AS n FROM short_link_click c WHERE $where GROUP BY 1 ORDER BY 2 DESC, 1 NULLS LAST LIMIT $limit",
                $params,
                $types,
            ),
        );

        $result = [
            'from' => $from->format('Y-m-d'),
            'to' => $to->format('Y-m-d'),
            'step' => $step,
            'total' => array_sum($buckets),
            'series' => $series,
            'devices' => $breakdown('c.device'),
            'os' => $breakdown('c.os'),
            // Приложение или узнанный домен; если не узнали — домен как есть; NULL — источник не передан
            'sources' => $breakdown('coalesce(c.app, c.ref_host)'),
            // Время суток: клики по московским часам 0–23 за период
            'hours' => $this->hours($where, $params, $types),
            'recent' => $this->recent($linkId, $from, $to),
            'tracked_since' => $this->firstDay($linkId)?->format('Y-m-d'),
            'untracked' => $this->untracked($linkId),
        ];
        if (null === $linkId) {
            $result['links'] = array_map(
                static fn (array $row): array => ['id' => (int) $row['id'], 'name' => $row['name'], 'slug' => $row['slug'], 'clicks' => (int) $row['n']],
                $this->db->fetchAllAssociative(
                    "SELECT l.id, l.name, l.slug, count(*) AS n FROM short_link_click c JOIN short_link l ON l.id = c.link_id
                     WHERE $where GROUP BY l.id ORDER BY n DESC, l.id DESC LIMIT 10",
                    $params,
                    $types,
                ),
            );
        }

        return $result;
    }

    /**
     * Последние клики периода, от новых: время до секунды (ISO с московским смещением), устройство, система, источник
     * и ссылка. $before — id последнего показанного клика: следующая страница («Показать ещё»).
     *
     * @return list<array{id: int, at: string, device: string, os: ?string, source: ?string, link: array{id: int, name: string, slug: string}}>
     */
    public function recent(?int $linkId, \DateTimeImmutable $from, \DateTimeImmutable $to, ?int $before = null, int $limit = self::RECENT): array
    {
        [$where, $params, $types] = $this->scope($linkId);
        $where .= ' AND c.clicked_at >= ? AND c.clicked_at < ?';
        $params[] = $from->format('Y-m-d H:i:sP');
        $params[] = $to->modify('+1 day')->format('Y-m-d H:i:sP');
        if (null !== $before) {
            $where .= ' AND (c.clicked_at, c.id) < (SELECT b.clicked_at, b.id FROM short_link_click b WHERE b.id = ?)';
            $params[] = $before;
            $types[\count($params) - 1] = ParameterType::INTEGER;
        }
        $tz = new \DateTimeZone(self::TZ);

        return array_map(
            static fn (array $row): array => [
                'id' => (int) $row['id'],
                'at' => (new \DateTimeImmutable((string) $row['clicked_at']))->setTimezone($tz)->format(\DateTimeInterface::ATOM),
                'device' => $row['device'],
                'os' => $row['os'],
                'source' => $row['source'],
                'link' => ['id' => (int) $row['link_id'], 'name' => $row['name'], 'slug' => $row['slug']],
            ],
            $this->db->fetchAllAssociative(
                "SELECT c.id, c.clicked_at, c.device, c.os, coalesce(c.app, c.ref_host) AS source, c.link_id, l.name, l.slug
                 FROM short_link_click c JOIN short_link l ON l.id = c.link_id
                 WHERE $where ORDER BY c.clicked_at DESC, c.id DESC LIMIT ".max(1, min($limit, 100)),
                $params,
                $types,
            ),
        );
    }

    /**
     * @param list<mixed>                                     $params
     * @param array<int, ParameterType|ArrayParameterType> $types
     *
     * @return list<int> 24 значения: клики в 0:00–0:59 … 23:00–23:59 по Москве
     */
    private function hours(string $where, array $params, array $types): array
    {
        $hours = array_fill(0, 24, 0);
        $tz = $this->db->quote(self::TZ);
        foreach ($this->db->fetchAllAssociative(
            "SELECT extract(hour FROM c.clicked_at AT TIME ZONE $tz)::int AS h, count(*) AS n FROM short_link_click c WHERE $where GROUP BY 1",
            $params,
            $types,
        ) as $row) {
            $hours[(int) $row['h']] = (int) $row['n'];
        }

        return $hours;
    }

    /** Переходы, засчитанные до появления short_link_click (20.12.2026): только в счётчике, без даты. */
    private function untracked(?int $linkId): int
    {
        [$where, $params, $types] = $this->scope($linkId, 'l.id');

        return (int) $this->db->fetchOne(
            "SELECT coalesce(sum(greatest(l.clicks - (SELECT count(*) FROM short_link_click c WHERE c.link_id = l.id), 0)), 0)
             FROM short_link l WHERE $where",
            $params,
            $types,
        );
    }

    /** @return array{string, list<mixed>, array<int, ParameterType|ArrayParameterType>} */
    private function scope(?int $linkId, string $column = 'c.link_id'): array
    {
        return null === $linkId ? ['TRUE', [], []] : ["$column = ?", [$linkId], [ParameterType::INTEGER]];
    }

    private static function days(\DateTimeImmutable $from, \DateTimeImmutable $to): int
    {
        return (int) $from->diff($to)->days + 1;
    }
}
