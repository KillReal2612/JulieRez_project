<?php

declare(strict_types=1);

namespace App\Entity;

use Doctrine\DBAL\Types\Types;
use Doctrine\ORM\Mapping as ORM;

/**
 * Доказательство согласия на обработку ПДн (SEO_SPEC §8): время, IP, user-agent,
 * URL страницы и версия текста. Одна запись на заявку, пишется в той же транзакции.
 */
#[ORM\Entity]
#[ORM\Table(name: 'consent_log')]
#[ORM\UniqueConstraint(name: 'consent_log_lead_uniq', columns: ['lead_id'])]
class ConsentLog
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column(type: Types::BIGINT)]
    private ?string $id = null;

    #[ORM\ManyToOne(targetEntity: Lead::class)]
    #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
    private Lead $lead;

    #[ORM\Column(type: Types::DATETIMETZ_IMMUTABLE)]
    private \DateTimeImmutable $createdAt;

    #[ORM\Column(length: 45, nullable: true)]
    private ?string $ip = null;

    #[ORM\Column(length: 512, nullable: true)]
    private ?string $userAgent = null;

    #[ORM\Column(length: 512)]
    private string $pageUrl;

    #[ORM\Column(length: 32)]
    private string $consentVersion;

    public function getId(): ?string
    {
        return $this->id;
    }

    public function getLead(): Lead
    {
        return $this->lead;
    }
}
