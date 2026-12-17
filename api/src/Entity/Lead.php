<?php

declare(strict_types=1);

namespace App\Entity;

use Doctrine\DBAL\Types\Types;
use Doctrine\ORM\Mapping as ORM;

/**
 * Заявка с формы. Запись создаёт App\Lead\LeadWriter одним SQL-запросом
 * (ON CONFLICT по Idempotency-Key); маппинг нужен для миграций и будущей админки.
 * Контекст обращения и атрибуция — недоверенные метаданные, все nullable.
 */
#[ORM\Entity]
#[ORM\Table(name: 'lead')]
#[ORM\Index(name: 'lead_created_at_idx', columns: ['created_at'])]
#[ORM\UniqueConstraint(name: 'lead_idempotency_key_uniq', columns: ['idempotency_key'])]
class Lead
{
    public const STATUS_NEW = 'new';

    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column(type: Types::BIGINT)]
    private ?string $id = null;

    #[ORM\Column(type: Types::DATETIMETZ_IMMUTABLE)]
    private \DateTimeImmutable $createdAt;

    /** new / in_progress / closed — HANDOFF §11.3, админка этап 1. */
    #[ORM\Column(length: 16)]
    private string $status = self::STATUS_NEW;

    #[ORM\Column(length: 80)]
    private string $name;

    #[ORM\Column(length: 200)]
    private string $contact;

    #[ORM\Column(type: Types::TEXT, nullable: true)]
    private ?string $message = null;

    /** Путь страницы, с которой отправлена форма. */
    #[ORM\Column(length: 255)]
    private string $page;

    // Контекст формы: передаётся и без согласия на аналитику.
    #[ORM\Column(length: 32, nullable: true)]
    private ?string $formId = null;

    #[ORM\Column(length: 16, nullable: true)]
    private ?string $formType = null;

    #[ORM\Column(length: 128, nullable: true)]
    private ?string $originPageId = null;

    #[ORM\Column(length: 255, nullable: true)]
    private ?string $originPagePath = null;

    #[ORM\Column(length: 128, nullable: true)]
    private ?string $ctaId = null;

    #[ORM\Column(length: 32, nullable: true)]
    private ?string $ctaSource = null;

    #[ORM\Column(length: 64, nullable: true)]
    private ?string $ctaText = null;

    #[ORM\Column(length: 128, nullable: true)]
    private ?string $sectionId = null;

    #[ORM\Column(type: Types::SMALLINT, nullable: true)]
    private ?int $sectionPosition = null;

    #[ORM\Column(length: 32, nullable: true)]
    private ?string $serviceId = null;

    // Атрибуция визита: только при согласии на аналитику.
    #[ORM\Column(length: 255, nullable: true)]
    private ?string $landingPage = null;

    #[ORM\Column(length: 256, nullable: true)]
    private ?string $source = null;

    #[ORM\Column(length: 255, nullable: true)]
    private ?string $referrer = null;

    #[ORM\Column(length: 256, nullable: true)]
    private ?string $utmSource = null;

    #[ORM\Column(length: 256, nullable: true)]
    private ?string $utmMedium = null;

    #[ORM\Column(length: 256, nullable: true)]
    private ?string $utmCampaign = null;

    #[ORM\Column(length: 256, nullable: true)]
    private ?string $utmContent = null;

    #[ORM\Column(length: 256, nullable: true)]
    private ?string $utmTerm = null;

    /** ClientID Яндекс Метрики — строка, не идентификатор заявки. */
    #[ORM\Column(length: 64, nullable: true)]
    private ?string $clientId = null;

    #[ORM\Column(type: Types::GUID, nullable: true)]
    private ?string $idempotencyKey = null;

    /** sha256 содержательных полей (имя, контакт, сообщение) для сверки повторов. */
    #[ORM\Column(length: 64)]
    private string $requestHash;

    public function getId(): ?string
    {
        return $this->id;
    }

    public function getCreatedAt(): \DateTimeImmutable
    {
        return $this->createdAt;
    }

    public function getStatus(): string
    {
        return $this->status;
    }
}
