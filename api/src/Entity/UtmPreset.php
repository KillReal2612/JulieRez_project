<?php

declare(strict_types=1);

namespace App\Entity;

use Doctrine\DBAL\Types\Types;
use Doctrine\ORM\Mapping as ORM;

/**
 * Своя кнопка в «UTM и ссылки», добавленная Юлей: источник, канал, кампания, формат контента или ключевое слово.
 * Встроенные кнопки — в admin/src/app/core/site.ts. Читается и пишется через DBAL (App\Link\UtmPresetQuery).
 */
#[ORM\Entity]
#[ORM\Table(name: 'utm_preset')]
class UtmPreset
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column(type: Types::BIGINT)]
    private ?string $id = null;

    /** source | medium | campaign | content | term */
    #[ORM\Column(length: 16)]
    private string $kind;

    /** Подпись кнопки. */
    #[ORM\Column(length: 40)]
    private string $label;

    /** Значение метки; у формата контента — код без даты (webinar → webinar_26_12_19). */
    #[ORM\Column(length: 100)]
    private string $value;

    /** Источник: канал, который ставится вместе с ним. */
    #[ORM\Column(length: 100, nullable: true)]
    private ?string $medium = null;

    /** Источник: группа кнопок — social, work, job_chats, influencer, other. */
    #[ORM\Column(length: 16, nullable: true)]
    private ?string $sourceGroup = null;

    /** Источник: начало короткой ссылки (julierez.ru/{slug}-post-1912). */
    #[ORM\Column(length: 20, nullable: true)]
    private ?string $slug = null;

    /** Формат контента: площадка (ключ форматов: inst, tg, chat…), NULL — везде. */
    #[ORM\Column(length: 16, nullable: true)]
    private ?string $scope = null;

    /** Формат контента: с датой публикации или постоянное место. */
    #[ORM\Column(options: ['default' => true])]
    private bool $dated = true;

    #[ORM\Column(type: Types::DATETIMETZ_IMMUTABLE)]
    private \DateTimeImmutable $createdAt;
}
