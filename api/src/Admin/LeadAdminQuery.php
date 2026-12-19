<?php

declare(strict_types=1);

namespace App\Admin;

use App\Entity\Lead;
use App\Lead\SourceGroup;
use Doctrine\DBAL\ArrayParameterType;
use Doctrine\DBAL\Connection;
use Doctrine\DBAL\ParameterType;
use Doctrine\DBAL\Query\QueryBuilder;
use Doctrine\DBAL\Types\Types;

/**
 * Чтение и правка заявок для админки. Только DBAL: запись заявок тоже идёт мимо ORM (App\Lead\LeadWriter).
 */
final class LeadAdminQuery
{
    public const PER_PAGE = 50;
    public const EXPORT_LIMIT = 10_000;

    /** Источник «без аналитики» в фильтре: source_group IS NULL. */
    public const SOURCE_NONE = 'none';

    /** form_type заявки, заведённой в админке: у неё нет страницы, пути и согласия с сайта. */
    public const FORM_MANUAL = 'manual';
    /** Процент просмотра, с которого видео считается досмотренным (как цель video_engaged). */
    public const VIDEO_WATCHED = 75;

    private const LIST_COLUMNS = 'id, created_at, status, name, contact, service_id, service_note, form_type, source_group, source, journey';

    public function __construct(private readonly Connection $db)
    {
    }

    /**
     * @param array{statuses: list<string>, source: ?string, search: string} $filter
     *
     * @return array{items: list<array<string, mixed>>, total: int, page: int, per_page: int, counts: array<string, int>, sources: array<string, int>}
     */
    public function list(array $filter, int $page): array
    {
        $qb = $this->filtered($filter);
        $total = (int) (clone $qb)->select('count(*)')->fetchOne();
        $rows = $qb->select(self::LIST_COLUMNS)
            ->orderBy('created_at', 'DESC')->addOrderBy('id', 'DESC')
            ->setFirstResult(($page - 1) * self::PER_PAGE)
            ->setMaxResults(self::PER_PAGE)
            ->fetchAllAssociative();

        $counts = array_fill_keys(Lead::STATUSES, 0);
        foreach ($this->db->fetchAllKeyValue('SELECT status, count(*) FROM lead GROUP BY status') as $status => $count) {
            $counts[$status] = (int) $count;
        }
        $sources = [];
        foreach ($this->db->fetchAllKeyValue("SELECT COALESCE(source_group, 'none'), count(*) FROM lead GROUP BY 1") as $group => $count) {
            $sources[$group] = (int) $count;
        }

        return [
            'items' => array_map($this->listItem(...), $rows),
            'total' => $total,
            'page' => $page,
            'per_page' => self::PER_PAGE,
            'counts' => $counts,
            'sources' => $sources,
        ];
    }

    /**
     * Источники для фильтра и формы: из коротких ссылок «UTM и ссылки» и из уже пришедших заявок.
     * Ссылка с новым источником сразу добавляет его в список, даже если заявок по ней ещё нет.
     *
     * @return list<string>
     */
    public function sourceOptions(): array
    {
        $keys = [];
        foreach ($this->db->fetchAllAssociative('SELECT DISTINCT utm_source, utm_medium FROM short_link') as $link) {
            $key = SourceGroup::classify('utm', $link['utm_source'], null, $link['utm_medium']);
            if (null !== $key) {
                $keys[$key] = true;
            }
        }
        foreach ($this->db->fetchFirstColumn('SELECT DISTINCT source_group FROM lead WHERE source_group IS NOT NULL') as $key) {
            $keys[$key] = true;
        }

        return array_keys($keys);
    }

    /**
     * Строки для CSV в том же порядке и с тем же фильтром, что список.
     *
     * @param array{statuses: list<string>, source: ?string, search: string} $filter
     *
     * @return list<array<string, mixed>>
     */
    public function export(array $filter): array
    {
        return $this->filtered($filter)
            ->select('id, created_at, status, name, contact, service_id, service_note, source_group, message, heard_from')
            ->orderBy('created_at', 'DESC')->addOrderBy('id', 'DESC')
            ->setMaxResults(self::EXPORT_LIMIT)
            ->fetchAllAssociative();
    }

    /** @return array<string, mixed>|null */
    public function find(int $id): ?array
    {
        $lead = $this->db->fetchAssociative('SELECT * FROM lead WHERE id = ?', [$id], [ParameterType::INTEGER]);
        if (false === $lead) {
            return null;
        }
        $consent = $this->db->fetchAssociative(
            'SELECT created_at, ip, user_agent, page_url, consent_version FROM consent_log WHERE lead_id = ?',
            [$id],
            [ParameterType::INTEGER],
        );
        $journey = $this->journey($lead['journey']);

        return [
            'id' => (int) $lead['id'],
            'created_at' => $this->iso($lead['created_at']),
            'updated_at' => $this->iso($lead['updated_at']),
            'status' => $lead['status'],
            'name' => $lead['name'],
            'contact' => $lead['contact'],
            'message' => $lead['message'],
            'heard_from' => $lead['heard_from'],
            'page' => $lead['page'],
            'source_group' => $lead['source_group'],
            'form' => [
                'form_id' => $lead['form_id'],
                'form_type' => $lead['form_type'],
                'origin_page_id' => $lead['origin_page_id'],
                'origin_page_path' => $lead['origin_page_path'],
                'cta_id' => $lead['cta_id'],
                'cta_source' => $lead['cta_source'],
                'cta_text' => $lead['cta_text'],
                'section_id' => $lead['section_id'],
                'section_position' => null === $lead['section_position'] ? null : (int) $lead['section_position'],
                'service_id' => $lead['service_id'],
                'service_note' => $lead['service_note'],
            ],
            'attribution' => [
                'landing_page' => $lead['landing_page'],
                'source' => $lead['source'],
                'referrer' => $lead['referrer'],
                'utm_source' => $lead['utm_source'],
                'utm_medium' => $lead['utm_medium'],
                'utm_campaign' => $lead['utm_campaign'],
                'utm_content' => $lead['utm_content'],
                'utm_term' => $lead['utm_term'],
                'client_id' => $lead['client_id'],
            ],
            'journey' => $journey,
            'journey_summary' => self::summary($journey, $lead['created_at']),
            'notes' => $this->notes($id),
            'consent' => false === $consent ? null : [
                'created_at' => $this->iso($consent['created_at']),
                'ip' => $consent['ip'],
                'user_agent' => $consent['user_agent'],
                'page_url' => $consent['page_url'],
                'version' => $consent['consent_version'],
            ],
        ];
    }

    /**
     * Заявка, заведённая вручную (звонок, личное сообщение, рекомендация).
     *
     * @param array<string, mixed> $fields из LeadInput::parse(create: true)
     */
    public function create(array $fields): int
    {
        $now = $this->now();

        return (int) $this->db->fetchOne(
            'INSERT INTO lead (created_at, status, name, contact, message, heard_from, page, form_type, service_id, service_note, source_group, request_hash)
             VALUES (:created_at, :status, :name, :contact, :message, :heard_from, :page, :form_type, :service_id, :service_note, :source_group, :request_hash)
             RETURNING id',
            [
                'created_at' => $fields['created_at'] ?? $now,
                'status' => $fields['status'],
                'name' => $fields['name'],
                'contact' => $fields['contact'],
                'message' => $fields['message'] ?? null,
                'heard_from' => $fields['heard_from'] ?? null,
                'page' => '',
                'form_type' => self::FORM_MANUAL,
                'service_id' => $fields['service_id'] ?? null,
                'service_note' => $fields['service_note'] ?? null,
                'source_group' => $fields['source_group'] ?? null,
                'request_hash' => self::FORM_MANUAL,
            ],
            ['created_at' => Types::DATETIMETZ_IMMUTABLE],
        );
    }

    /**
     * Правка полей заявки (статус, имя, контакт, сообщение, услуга, источник; дата — только у заведённых вручную).
     *
     * @param array<string, mixed> $fields из LeadInput::parse
     */
    public function update(int $id, array $fields): bool
    {
        $fields['updated_at'] = $this->now();

        return 1 === $this->db->update('lead', $fields, ['id' => $id], [
            'updated_at' => Types::DATETIMETZ_IMMUTABLE,
            'created_at' => Types::DATETIMETZ_IMMUTABLE,
        ]);
    }

    /**
     * Безвозвратное удаление: заявка, согласие и заметки (ON DELETE CASCADE) + запись в журнал без ПДн.
     * В ежедневных дампах заявка остаётся до их ротации (deploy/server/backup.sh, 14 дней).
     *
     * @return bool false — заявки нет
     */
    public function delete(int $id, string $deletedBy, string $reason): bool
    {
        return $this->db->transactional(function (Connection $db) use ($id, $deletedBy, $reason): bool {
            $createdAt = $db->fetchOne('DELETE FROM lead WHERE id = ? RETURNING created_at', [$id], [ParameterType::INTEGER]);
            if (false === $createdAt) {
                return false;
            }
            $db->insert('lead_deletion', [
                'lead_id' => $id,
                'lead_created_at' => $createdAt,
                'deleted_at' => $this->now(),
                'deleted_by' => $deletedBy,
                'reason' => $reason,
            ], ['deleted_at' => Types::DATETIMETZ_IMMUTABLE]);

            return true;
        });
    }

    /** form_type заявки; false — заявки нет. */
    public function formType(int $id): string|false|null
    {
        $row = $this->db->fetchAssociative('SELECT form_type FROM lead WHERE id = ?', [$id], [ParameterType::INTEGER]);

        return false === $row ? false : $row['form_type'];
    }

    /** @return array{id: int, created_at: string, body: string}|null null — заявки нет */
    public function addNote(int $id, string $body): ?array
    {
        return $this->db->transactional(function (Connection $db) use ($id, $body): ?array {
            $now = $this->now();
            $noteId = $db->fetchOne(
                'INSERT INTO lead_note (lead_id, created_at, body) SELECT id, :now, :body FROM lead WHERE id = :id RETURNING id',
                ['now' => $now, 'body' => $body, 'id' => $id],
                ['now' => Types::DATETIMETZ_IMMUTABLE, 'id' => ParameterType::INTEGER],
            );
            if (false === $noteId) {
                return null;
            }
            $db->update('lead', ['updated_at' => $now], ['id' => $id], ['updated_at' => Types::DATETIMETZ_IMMUTABLE]);

            return ['id' => (int) $noteId, 'created_at' => $now->format('Y-m-d\TH:i:s\Z'), 'body' => $body];
        });
    }

    /**
     * Сводка пути для списка и карточки: «6 мин 24 с · 2 кейса · 4 работы», слайды и видео.
     *
     * @param list<array<string, mixed>>|null $journey
     *
     * @return array{duration: int, cases: int, works: int, slides_seen: int, slides_total: int, videos: int, videos_full: int}|null
     */
    public static function summary(?array $journey, string $createdAt): ?array
    {
        if (!$journey) {
            return null;
        }
        $cases = $works = $videos = [];
        $seen = $total = $full = 0;
        foreach ($journey as $step) {
            $key = $step['id'] ?? $step['path'];
            if ('page' === $step['type'] && 'case' === ($step['kind'] ?? null)) {
                $cases[$step['path']] = true;
            } elseif ('work' === $step['type']) {
                $works[$key] = $step;
            } elseif ('video' === $step['type']) {
                $videos[$key] = $step;
            }
        }
        foreach ($works as $work) {
            if (isset($work['slides'])) {
                $seen += substr_count($work['slides'], '1');
                $total += \strlen($work['slides']);
            }
        }
        foreach ($videos as $video) {
            // «Досмотрено» — тот же порог, что у цели video_engaged в Метрике (site/src/scripts/analytics/video.ts)
            $full += ($video['percent'] ?? 0) >= self::VIDEO_WATCHED ? 1 : 0;
        }

        return [
            'duration' => max(0, (new \DateTimeImmutable($createdAt))->getTimestamp() - (new \DateTimeImmutable($journey[0]['at']))->getTimestamp()),
            'cases' => \count($cases),
            'works' => \count($works),
            'slides_seen' => $seen,
            'slides_total' => $total,
            'videos' => \count($videos),
            'videos_full' => $full,
        ];
    }

    /** @param array{statuses: list<string>, source: ?string, search: string} $filter */
    private function filtered(array $filter): QueryBuilder
    {
        $qb = $this->db->createQueryBuilder()->from('lead');
        if ($filter['statuses']) {
            $qb->andWhere('status IN (:statuses)')->setParameter('statuses', $filter['statuses'], ArrayParameterType::STRING);
        }
        if (self::SOURCE_NONE === $filter['source']) {
            $qb->andWhere('source_group IS NULL');
        } elseif (null !== $filter['source'] && \in_array($filter['source'], SourceGroup::DETAILED, true)) {
            // «Блогеры» — все блогеры: influencer и influencer:danya_volk
            $qb->andWhere("(source_group = :source OR source_group LIKE :detailed)")
                ->setParameter('source', $filter['source'])
                ->setParameter('detailed', $filter['source'].':%');
        } elseif (null !== $filter['source']) {
            $qb->andWhere('source_group = :source')->setParameter('source', $filter['source']);
        }

        $search = $filter['search'];
        if ('' !== $search) {
            // Имя, контакт, сообщение, заметки, № заявки и название услуги («аудит» → audit)
            $or = ['name ILIKE :q', 'contact ILIKE :q', 'message ILIKE :q', 'heard_from ILIKE :q', 'service_note ILIKE :q', 'EXISTS (SELECT 1 FROM lead_note n WHERE n.lead_id = lead.id AND n.body ILIKE :q)'];
            $qb->setParameter('q', '%'.addcslashes($search, '%_\\').'%');
            if (preg_match('/^(?:№\s*)?(\d{1,18})$/u', $search, $m)) {
                $or[] = 'id = :number';
                $qb->setParameter('number', (int) $m[1], ParameterType::INTEGER);
            }
            $services = array_keys(array_filter(Labels::SERVICES, static fn (string $label) => false !== mb_stripos($label, $search)));
            if ($services) {
                $or[] = 'service_id IN (:services)';
                $qb->setParameter('services', $services, ArrayParameterType::STRING);
            }
            $qb->andWhere('('.implode(' OR ', $or).')');
        }

        return $qb;
    }

    /** @param array<string, mixed> $row */
    private function listItem(array $row): array
    {
        $journey = $this->journey($row['journey']);

        return [
            'id' => (int) $row['id'],
            'created_at' => $this->iso($row['created_at']),
            'status' => $row['status'],
            'name' => $row['name'],
            'contact' => $row['contact'],
            'service_id' => $row['service_id'],
            'service_note' => $row['service_note'],
            'form_type' => $row['form_type'],
            'source_group' => $row['source_group'],
            // Посетитель разрешил аналитику: сайт прислал источник визита (без согласия его нет, source_group могли поставить вручную)
            'analytics' => null !== $row['source'],
            'journey_summary' => self::summary($journey, $row['created_at']),
        ];
    }

    /** @return list<array{id: int, created_at: string, body: string}> */
    private function notes(int $id): array
    {
        $rows = $this->db->fetchAllAssociative(
            'SELECT id, created_at, body FROM lead_note WHERE lead_id = ? ORDER BY created_at, id',
            [$id],
            [ParameterType::INTEGER],
        );

        return array_map(fn (array $r) => ['id' => (int) $r['id'], 'created_at' => $this->iso($r['created_at']), 'body' => $r['body']], $rows);
    }

    /** @return list<array<string, mixed>>|null */
    private function journey(?string $json): ?array
    {
        if (null === $json) {
            return null;
        }
        $steps = json_decode($json, true);

        return \is_array($steps) && $steps ? $steps : null;
    }

    private function now(): \DateTimeImmutable
    {
        return new \DateTimeImmutable('now', new \DateTimeZone('UTC'));
    }

    private function iso(?string $value): ?string
    {
        return null === $value ? null : (new \DateTimeImmutable($value))->setTimezone(new \DateTimeZone('UTC'))->format('Y-m-d\TH:i:s\Z');
    }
}
