<?php

declare(strict_types=1);

namespace App\Link;

use Doctrine\DBAL\Connection;
use Doctrine\DBAL\Exception\UniqueConstraintViolationException;
use Doctrine\DBAL\ParameterType;

/**
 * Короткие ссылки: список и правка для админки, поиск по slug для редиректа. Только DBAL.
 */
final class ShortLinkQuery
{
    public const LIST_LIMIT = 500;

    /** Без похожих символов (0/o, 1/l/i): идентификатор диктуют и перепечатывают. */
    private const SLUG_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
    private const SLUG_LENGTH = 6;

    private const COLUMNS = 'id, slug, name, target, utm_source, utm_medium, utm_campaign, utm_content, utm_term, active, clicks, last_click_at, created_at, updated_at, created_by';

    public function __construct(private readonly Connection $db, private readonly string $siteOrigin)
    {
    }

    /**
     * @param array{search: string, source: ?string, active: ?bool} $filter
     *
     * @return array{items: list<array<string, mixed>>, total: int, sources: array<string, int>}
     */
    public function list(array $filter): array
    {
        $qb = $this->db->createQueryBuilder()->from('short_link');
        if ('' !== $filter['search']) {
            $like = '%'.addcslashes(mb_strtolower($filter['search']), '%_\\').'%';
            $qb->andWhere("LOWER(name || ' ' || slug || ' ' || target || ' ' || utm_source || ' ' || utm_medium || ' ' || utm_campaign || ' ' || COALESCE(utm_content, '') || ' ' || COALESCE(utm_term, '')) LIKE :q")
                ->setParameter('q', $like);
        }
        if (null !== $filter['source']) {
            $qb->andWhere('LOWER(utm_source) = :source')->setParameter('source', mb_strtolower($filter['source']));
        }
        if (null !== $filter['active']) {
            $qb->andWhere('active = :active')->setParameter('active', $filter['active'], ParameterType::BOOLEAN);
        }
        $rows = $qb->select(self::COLUMNS)
            ->orderBy('created_at', 'DESC')->addOrderBy('id', 'DESC')
            ->setMaxResults(self::LIST_LIMIT)
            ->fetchAllAssociative();

        $sources = [];
        foreach ($this->db->fetchAllKeyValue('SELECT LOWER(utm_source), count(*) FROM short_link GROUP BY 1 ORDER BY 1') as $source => $count) {
            $sources[$source] = (int) $count;
        }

        return [
            'items' => array_map($this->item(...), $rows),
            'total' => (int) $this->db->fetchOne('SELECT count(*) FROM short_link'),
            'sources' => $sources,
        ];
    }

    /** @return array<string, mixed>|null */
    public function find(int $id): ?array
    {
        $row = $this->db->fetchAssociative('SELECT '.self::COLUMNS.' FROM short_link WHERE id = ?', [$id], [ParameterType::INTEGER]);

        return false === $row ? null : $this->item($row);
    }

    /**
     * @param array<string, mixed> $fields поля из ShortLinkInput::parse (slug может отсутствовать — сгенерируем)
     *
     * @return int|null id; null — slug уже занят
     */
    public function create(array $fields, string $createdBy): ?int
    {
        $now = (new \DateTimeImmutable('now', new \DateTimeZone('UTC')))->format('Y-m-d H:i:sP');
        $row = [
            'name' => $fields['name'],
            'target' => $fields['target'],
            'utm_source' => $fields['utm_source'],
            'utm_medium' => $fields['utm_medium'],
            'utm_campaign' => $fields['utm_campaign'],
            'utm_content' => $fields['utm_content'] ?? null,
            'utm_term' => $fields['utm_term'] ?? null,
            'active' => $fields['active'] ?? true,
            'created_at' => $now,
            'updated_at' => $now,
            'created_by' => $createdBy,
        ];
        $types = ['active' => ParameterType::BOOLEAN];

        if (isset($fields['slug'])) {
            return $this->insert($row + ['slug' => $fields['slug']], $types);
        }
        for ($attempt = 0; $attempt < 10; ++$attempt) {
            $id = $this->insert($row + ['slug' => $this->randomSlug()], $types);
            if (null !== $id) {
                return $id;
            }
        }

        throw new \RuntimeException('Не удалось подобрать свободный slug');
    }

    /** @param array<string, mixed> $fields без slug: он не меняется */
    public function update(int $id, array $fields): bool
    {
        $fields['updated_at'] = (new \DateTimeImmutable('now', new \DateTimeZone('UTC')))->format('Y-m-d H:i:sP');

        return $this->db->update('short_link', $fields, ['id' => $id], ['active' => ParameterType::BOOLEAN]) > 0;
    }

    public function slugTaken(string $slug): bool
    {
        return false !== $this->db->fetchOne('SELECT 1 FROM short_link WHERE slug = ?', [$slug]);
    }

    public function currentSlug(int $id): ?string
    {
        $slug = $this->db->fetchOne('SELECT slug FROM short_link WHERE id = ?', [$id], [ParameterType::INTEGER]);

        return false === $slug ? null : $slug;
    }

    /**
     * Для редиректа: назначение с метками, если ссылка включена; переход засчитывается здесь же —
     * счётчик и строка short_link_click одним запросом.
     *
     * @param array{device: string, os: ?string, app: ?string, ref_host: ?string}|null $click null — не считать
     *
     * @return array{active: bool, location: string}|null
     */
    public function resolve(string $slug, ?array $click): ?array
    {
        $row = $this->db->fetchAssociative('SELECT '.self::COLUMNS.' FROM short_link WHERE slug = ?', [$slug]);
        if (false === $row) {
            return null;
        }
        if (!$row['active']) {
            return ['active' => false, 'location' => '/'];
        }
        if (null !== $click) {
            $this->db->executeStatement(
                'WITH counted AS (UPDATE short_link SET clicks = clicks + 1, last_click_at = now() WHERE id = ? RETURNING id, last_click_at)
                 INSERT INTO short_link_click (link_id, clicked_at, device, os, app, ref_host) SELECT id, last_click_at, ?, ?, ?, ? FROM counted',
                [$row['id'], $click['device'], $click['os'], $click['app'], $click['ref_host']],
                [ParameterType::INTEGER],
            );
        }

        return ['active' => true, 'location' => self::location($row)];
    }

    /**
     * Путь с метками: /services?x=1&utm_source=…#faq. Метки после своих параметров страницы, пустые не попадают.
     *
     * @param array<string, mixed> $link
     */
    public static function location(array $link): string
    {
        $target = (string) $link['target'];
        $fragment = '';
        if (false !== $hash = strpos($target, '#')) {
            $fragment = substr($target, $hash);
            $target = substr($target, 0, $hash);
        }
        $utm = [];
        foreach (ShortLinkInput::UTM as $key) {
            if (null !== ($link[$key] ?? null) && '' !== $link[$key]) {
                $utm[$key] = $link[$key];
            }
        }
        $query = http_build_query($utm, '', '&', \PHP_QUERY_RFC3986);
        if ('' !== $query) {
            $target .= (str_contains($target, '?') ? '&' : '?').$query;
        }

        return $target.$fragment;
    }

    /** @param array<string, mixed> $row */
    private function item(array $row): array
    {
        $origin = rtrim($this->siteOrigin, '/');

        return [
            'id' => (int) $row['id'],
            'slug' => $row['slug'],
            'name' => $row['name'],
            'target' => $row['target'],
            'utm_source' => $row['utm_source'],
            'utm_medium' => $row['utm_medium'],
            'utm_campaign' => $row['utm_campaign'],
            'utm_content' => $row['utm_content'],
            'utm_term' => $row['utm_term'],
            'active' => (bool) $row['active'],
            'clicks' => (int) $row['clicks'],
            'last_click_at' => $this->iso($row['last_click_at']),
            'created_at' => $this->iso($row['created_at']),
            'updated_at' => $this->iso($row['updated_at']),
            'created_by' => $row['created_by'],
            'full_url' => $origin.self::location($row),
            'short_url' => $origin.'/'.$row['slug'],
        ];
    }

    /**
     * @param array<string, mixed>             $row
     * @param array<string, ParameterType>     $types
     */
    private function insert(array $row, array $types): ?int
    {
        try {
            $this->db->insert('short_link', $row, $types);
        } catch (UniqueConstraintViolationException) {
            return null;
        }

        return (int) $this->db->lastInsertId();
    }

    private function randomSlug(): string
    {
        $slug = '';
        for ($i = 0; $i < self::SLUG_LENGTH; ++$i) {
            $slug .= self::SLUG_ALPHABET[random_int(0, \strlen(self::SLUG_ALPHABET) - 1)];
        }

        return $slug;
    }

    private function iso(?string $value): ?string
    {
        return null === $value ? null : (new \DateTimeImmutable($value))->setTimezone(new \DateTimeZone('UTC'))->format(\DATE_ATOM);
    }
}
