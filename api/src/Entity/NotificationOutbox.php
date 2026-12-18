<?php

declare(strict_types=1);

namespace App\Entity;

use Doctrine\DBAL\Types\Types;
use Doctrine\ORM\Mapping as ORM;

/**
 * Очередь уведомлений о новых заявках. Строка пишется в той же транзакции, что и заявка (App\Lead\LeadWriter),
 * отправляет App\Notification\LeadNotifier. В самом уведомлении данных заявки нет — только «новая заявка» и ссылка на вход.
 */
#[ORM\Entity]
#[ORM\Table(name: 'notification_outbox')]
#[ORM\Index(name: 'notification_outbox_sent_at_idx', columns: ['sent_at'])]
class NotificationOutbox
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

    /** NULL — ещё не отправлено. */
    #[ORM\Column(type: Types::DATETIMETZ_IMMUTABLE, nullable: true)]
    private ?\DateTimeImmutable $sentAt = null;

    #[ORM\Column(type: Types::SMALLINT, options: ['default' => 0])]
    private int $attempts = 0;

    /** Последняя ошибка отправки: класс и текст ответа почтового сервера, без адресов и паролей. */
    #[ORM\Column(length: 255, nullable: true)]
    private ?string $lastError = null;

    public function getId(): ?string
    {
        return $this->id;
    }
}
