<?php

declare(strict_types=1);

namespace App\Entity;

use Doctrine\DBAL\Types\Types;
use Doctrine\ORM\Mapping as ORM;

/**
 * Настройки сайта из админки (раздел «Оформление»): ключ → JSON. Первая — winter (App\Site\WinterSettings).
 * Читается и пишется через DBAL; маппинг нужен для миграций.
 */
#[ORM\Entity]
#[ORM\Table(name: 'site_setting')]
class SiteSetting
{
    #[ORM\Id]
    #[ORM\Column(length: 64)]
    private string $name;

    #[ORM\Column(type: Types::JSON, options: ['jsonb' => true])]
    private array $value = [];

    #[ORM\Column(type: Types::DATETIMETZ_IMMUTABLE)]
    private \DateTimeImmutable $updatedAt;

    #[ORM\Column(length: 64, nullable: true)]
    private ?string $updatedBy = null;

    public function getName(): string
    {
        return $this->name;
    }
}
