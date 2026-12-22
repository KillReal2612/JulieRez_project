<?php

declare(strict_types=1);

namespace App\Entity;

use Doctrine\DBAL\Types\Types;
use Doctrine\ORM\Mapping as ORM;

/**
 * Один переход по короткой ссылке — для графиков в админке (с 2026-12-20; до этого был только счётчик short_link.clicks).
 * Пишется вместе со счётчиком (App\Link\ShortLinkQuery::resolve), те же правила: без HEAD, ботов и предзагрузки.
 * Ни IP, ни полного User-Agent: только тип устройства, система, приложение и домен, с которого пришли.
 */
#[ORM\Entity]
#[ORM\Table(name: 'short_link_click')]
#[ORM\Index(name: 'short_link_click_link_at_idx', columns: ['link_id', 'clicked_at'])]
#[ORM\Index(name: 'short_link_click_at_idx', columns: ['clicked_at'])]
class ShortLinkClick
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column(type: Types::BIGINT)]
    private ?string $id = null;

    #[ORM\ManyToOne(targetEntity: ShortLink::class)]
    #[ORM\JoinColumn(name: 'link_id', nullable: false, onDelete: 'CASCADE')]
    private ShortLink $link;

    #[ORM\Column(type: Types::DATETIMETZ_IMMUTABLE)]
    private \DateTimeImmutable $clickedAt;

    /** mobile | tablet | desktop */
    #[ORM\Column(length: 8)]
    private string $device;

    /** ios | android | windows | macos | linux; NULL — не распознана. */
    #[ORM\Column(length: 8, nullable: true)]
    private ?string $os = null;

    /** Приложение, во встроенном браузере которого открыли ссылку, или узнанный домен-источник: instagram, telegram, vk… */
    #[ORM\Column(length: 16, nullable: true)]
    private ?string $app = null;

    /** Домен из Referer без www; NULL — браузер его не передал (так чаще всего из приложений и мессенджеров). */
    #[ORM\Column(length: 100, nullable: true)]
    private ?string $refHost = null;
}
