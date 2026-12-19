<?php

declare(strict_types=1);

namespace App\Entity;

use Doctrine\DBAL\Types\Types;
use Doctrine\ORM\Mapping as ORM;

/**
 * Короткая ссылка julierez.ru/{slug} (прежний вид julierez.ru/r/{slug} — 301 сюда в nginx) → страница сайта с UTM-метками (раздел админки «UTM и ссылки»).
 * Читается и пишется через DBAL (App\Link\ShortLinkQuery); маппинг нужен для миграций.
 * Назначение хранится путём на своём домене (/services?x=1#faq) — на чужие сайты редирект невозможен.
 */
#[ORM\Entity]
#[ORM\Table(name: 'short_link')]
#[ORM\Index(name: 'short_link_created_at_idx', columns: ['created_at'])]
#[ORM\UniqueConstraint(name: 'short_link_slug_uniq', columns: ['slug'])]
class ShortLink
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column(type: Types::BIGINT)]
    private ?string $id = null;

    /** Строчные латинские буквы, цифры и дефис; не меняется после создания — ссылка уже может быть опубликована. */
    #[ORM\Column(length: 32)]
    private string $slug;

    #[ORM\Column(length: 120)]
    private string $name;

    /** Путь с необязательными query и фрагментом, без UTM: /cases/foo?x=1#top */
    #[ORM\Column(length: 500)]
    private string $target;

    #[ORM\Column(length: 100)]
    private string $utmSource;

    #[ORM\Column(length: 100)]
    private string $utmMedium;

    #[ORM\Column(length: 100)]
    private string $utmCampaign;

    #[ORM\Column(length: 100, nullable: true)]
    private ?string $utmContent = null;

    #[ORM\Column(length: 100, nullable: true)]
    private ?string $utmTerm = null;

    /** Выключенная ссылка ведёт на главную без меток, переходы не считаются. */
    #[ORM\Column(options: ['default' => true])]
    private bool $active = true;

    /** Переходы по короткой ссылке (без HEAD-запросов и известных ботов). Это не визиты Метрики. */
    #[ORM\Column(type: Types::INTEGER, options: ['default' => 0])]
    private int $clicks = 0;

    #[ORM\Column(type: Types::DATETIMETZ_IMMUTABLE, nullable: true)]
    private ?\DateTimeImmutable $lastClickAt = null;

    #[ORM\Column(type: Types::DATETIMETZ_IMMUTABLE)]
    private \DateTimeImmutable $createdAt;

    #[ORM\Column(type: Types::DATETIMETZ_IMMUTABLE)]
    private \DateTimeImmutable $updatedAt;

    /** Логин администратора, создавшего ссылку. */
    #[ORM\Column(length: 64, nullable: true)]
    private ?string $createdBy = null;

    public function getId(): ?string
    {
        return $this->id;
    }

    public function getSlug(): string
    {
        return $this->slug;
    }
}
