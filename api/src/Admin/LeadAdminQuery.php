<?php

declare(strict_types=1);

namespace App\Admin;

use App\Entity\Lead;
use Doctrine\DBAL\ArrayParameterType;
use Doctrine\DBAL\Connection;
use Doctrine\DBAL\ParameterType;
use Doctrine\DBAL\Types\Types;

/**
 * Чтение и правка заявок для админки. Только DBAL: запись заявок тоже идёт мимо ORM (App\Lead\LeadWriter).
 */
final class LeadAdminQuery
{
    public const PER_PAGE = 50;

    private const LIST_COLUMNS = 'id, created_at, status, name, contact, message, service_id, page, source, note';

    public function __construct(private readonly Connection $db)
    {
    }

    /**
     * @param list<string> $statuses пусто — все
     *
     * @return array{items: list<array<string, mixed>>, total: int, page: int, per_page: int, counts: array<string, int>}
     */
    public function list(array $statuses, string $search, int $page): array
    {
        $qb = $this->db->createQueryBuilder()->from('lead');
        if ($statuses) {
            $qb->andWhere('status IN (:statuses)')->setParameter('statuses', $statuses, ArrayParameterType::STRING);
        }
        if ('' !== $search) {
            $like = '%'.addcslashes($search, '%_\\').'%';
            $qb->andWhere('(name ILIKE :q OR contact ILIKE :q OR message ILIKE :q OR note ILIKE :q)')->setParameter('q', $like);
        }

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

        return [
            'items' => array_map($this->listItem(...), $rows),
            'total' => $total,
            'page' => $page,
            'per_page' => self::PER_PAGE,
            'counts' => $counts,
        ];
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

        return [
            'id' => (int) $lead['id'],
            'created_at' => $this->iso($lead['created_at']),
            'updated_at' => $this->iso($lead['updated_at']),
            'status' => $lead['status'],
            'name' => $lead['name'],
            'contact' => $lead['contact'],
            'message' => $lead['message'],
            'note' => $lead['note'],
            'page' => $lead['page'],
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
     * @param array{status?: string, note?: string|null} $changes уже проверенные значения
     */
    public function update(int $id, array $changes): bool
    {
        if (!$changes) {
            return false !== $this->db->fetchOne('SELECT 1 FROM lead WHERE id = ?', [$id], [ParameterType::INTEGER]);
        }
        $changes['updated_at'] = new \DateTimeImmutable('now', new \DateTimeZone('UTC'));

        return 1 === $this->db->update('lead', $changes, ['id' => $id], ['updated_at' => Types::DATETIMETZ_IMMUTABLE]);
    }

    /** @param array<string, mixed> $row */
    private function listItem(array $row): array
    {
        $message = $row['message'];

        return [
            'id' => (int) $row['id'],
            'created_at' => $this->iso($row['created_at']),
            'status' => $row['status'],
            'name' => $row['name'],
            'contact' => $row['contact'],
            'message_preview' => null === $message ? null : mb_strimwidth(preg_replace('/\s+/u', ' ', $message), 0, 140, '…'),
            'service_id' => $row['service_id'],
            'page' => $row['page'],
            'source' => $row['source'],
            'has_note' => null !== $row['note'] && '' !== $row['note'],
        ];
    }

    private function iso(?string $value): ?string
    {
        return null === $value ? null : (new \DateTimeImmutable($value))->setTimezone(new \DateTimeZone('UTC'))->format('Y-m-d\TH:i:s\Z');
    }
}
