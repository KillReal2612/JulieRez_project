<?php

declare(strict_types=1);

namespace App\Entity;

use Doctrine\DBAL\Types\Types;
use Doctrine\ORM\Mapping as ORM;

/**
 * Заметка автора к заявке («Мои заметки» в админке). Только добавление: правки и удаления нет,
 * удаляется вместе с заявкой (срок хранения из политики).
 */
#[ORM\Entity]
#[ORM\Table(name: 'lead_note')]
#[ORM\Index(name: 'lead_note_lead_idx', columns: ['lead_id', 'created_at'])]
class LeadNote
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

    #[ORM\Column(type: Types::TEXT)]
    private string $body;

    public function getId(): ?string
    {
        return $this->id;
    }

    public function getLead(): Lead
    {
        return $this->lead;
    }
}
