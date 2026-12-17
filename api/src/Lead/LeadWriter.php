<?php

declare(strict_types=1);

namespace App\Lead;

use Doctrine\DBAL\Connection;
use Doctrine\DBAL\ParameterType;
use Doctrine\DBAL\Types\Types;

/**
 * Атомарная запись заявки и согласия. Возвращает ID только после COMMIT.
 *
 * Повторы: уникальный индекс по idempotency_key + ON CONFLICT DO NOTHING.
 * Параллельный запрос с тем же ключом ждёт фиксации первого и получает его ID.
 */
final class LeadWriter
{
    public function __construct(private readonly Connection $connection)
    {
    }

    /**
     * Ранее сохранённая заявка с тем же ключом.
     *
     * @throws LeadRejected 409, если по ключу сохранено другое содержание
     */
    public function findReplay(LeadSubmission $lead): ?string
    {
        if (null === $lead->idempotencyKey) {
            return null;
        }
        $row = $this->connection->fetchAssociative(
            'SELECT id, request_hash FROM lead WHERE idempotency_key = :key',
            ['key' => $lead->idempotencyKey],
        );
        if (false === $row) {
            return null;
        }
        if (!hash_equals($row['request_hash'], $lead->contentHash())) {
            throw new LeadRejected(409, 'idempotency_conflict');
        }

        return (string) $row['id'];
    }

    /**
     * @throws LeadRejected 409 при гонке двух разных запросов с одним ключом
     */
    public function save(LeadSubmission $lead, ConsentProof $consent): string
    {
        $now = new \DateTimeImmutable('now', new \DateTimeZone('UTC'));

        $id = $this->connection->transactional(function (Connection $db) use ($lead, $consent, $now): ?string {
            $id = $db->fetchOne(
                'INSERT INTO lead (
                    created_at, status, name, contact, message, page,
                    form_id, form_type, origin_page_id, origin_page_path, cta_id, cta_source, cta_text,
                    section_id, section_position, service_id,
                    landing_page, source, referrer, utm_source, utm_medium, utm_campaign, utm_content, utm_term,
                    client_id, idempotency_key, request_hash
                ) VALUES (
                    :created_at, :status, :name, :contact, :message, :page,
                    :form_id, :form_type, :origin_page_id, :origin_page_path, :cta_id, :cta_source, :cta_text,
                    :section_id, :section_position, :service_id,
                    :landing_page, :source, :referrer, :utm_source, :utm_medium, :utm_campaign, :utm_content, :utm_term,
                    :client_id, :idempotency_key, :request_hash
                )
                ON CONFLICT (idempotency_key) DO NOTHING
                RETURNING id',
                [
                    'created_at' => $now,
                    'status' => 'new',
                    'name' => $lead->name,
                    'contact' => $lead->contact,
                    'message' => $lead->message,
                    'page' => $lead->page,
                    'form_id' => $lead->formId,
                    'form_type' => $lead->formType,
                    'origin_page_id' => $lead->originPageId,
                    'origin_page_path' => $lead->originPagePath,
                    'cta_id' => $lead->ctaId,
                    'cta_source' => $lead->ctaSource,
                    'cta_text' => $lead->ctaText,
                    'section_id' => $lead->sectionId,
                    'section_position' => $lead->sectionPosition,
                    'service_id' => $lead->serviceId,
                    'landing_page' => $lead->landingPage,
                    'source' => $lead->source,
                    'referrer' => $lead->referrer,
                    'utm_source' => $lead->utm['utm_source'] ?? null,
                    'utm_medium' => $lead->utm['utm_medium'] ?? null,
                    'utm_campaign' => $lead->utm['utm_campaign'] ?? null,
                    'utm_content' => $lead->utm['utm_content'] ?? null,
                    'utm_term' => $lead->utm['utm_term'] ?? null,
                    'client_id' => $lead->clientId,
                    'idempotency_key' => $lead->idempotencyKey,
                    'request_hash' => $lead->contentHash(),
                ],
                [
                    'created_at' => Types::DATETIMETZ_IMMUTABLE,
                    'section_position' => null === $lead->sectionPosition ? ParameterType::NULL : ParameterType::INTEGER,
                ],
            );
            if (false === $id) {
                return null;
            }

            $db->insert('consent_log', [
                'lead_id' => $id,
                'created_at' => $now,
                'ip' => $consent->ip,
                'user_agent' => $consent->userAgent,
                'page_url' => $consent->pageUrl,
                'consent_version' => $consent->version,
            ], [
                'created_at' => Types::DATETIMETZ_IMMUTABLE,
            ]);

            return (string) $id;
        });

        // Ключ занял параллельный запрос: он уже зафиксирован, сверяем содержание.
        return $id ?? $this->findReplay($lead) ?? throw new \LogicException('Idempotency conflict without a stored lead');
    }
}
