<?php

declare(strict_types=1);

namespace App\Entity;

use Doctrine\DBAL\Types\Types;
use Doctrine\ORM\Mapping as ORM;

/**
 * Журнал уничтожения заявок (ст. 21 152-ФЗ, приказ РКН № 179: подтверждение уничтожения — выгрузка из журнала).
 * Персональных данных клиента нет: номер и дата заявки, кто и когда удалил, причина.
 * Связи с lead нет — заявки уже нет.
 */
#[ORM\Entity]
#[ORM\Table(name: 'lead_deletion')]
#[ORM\Index(name: 'lead_deletion_deleted_at_idx', columns: ['deleted_at'])]
class LeadDeletion
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column(type: Types::BIGINT)]
    private ?string $id = null;

    #[ORM\Column(type: Types::BIGINT)]
    private string $leadId;

    #[ORM\Column(type: Types::DATETIMETZ_IMMUTABLE)]
    private \DateTimeImmutable $leadCreatedAt;

    #[ORM\Column(type: Types::DATETIMETZ_IMMUTABLE)]
    private \DateTimeImmutable $deletedAt;

    /** Логин в админке; system — автоудаление по сроку. */
    #[ORM\Column(length: 64)]
    private string $deletedBy;

    /** Ключ из App\Admin\Labels::DELETE_REASONS. */
    #[ORM\Column(length: 16)]
    private string $reason;

    public function getId(): ?string
    {
        return $this->id;
    }
}
