<?php

declare(strict_types=1);

namespace App\Lead;

/**
 * Проверенная заявка. Обязательные поля формы прошли валидацию,
 * метаданные — либо корректное значение, либо null.
 */
final readonly class LeadSubmission
{
    /**
     * @param array<string, ?string> $utm     ключи из LeadDictionary::UTM_KEYS
     * @param list<array<string, mixed>>  $journey шаги из JourneyParser, время — `ago` в секундах до отправки
     */
    public function __construct(
        public string $name,
        public string $contact,
        public ?string $message,
        public string $page,
        public ?string $idempotencyKey,
        public ?string $formId = null,
        public ?string $formType = null,
        public ?string $originPageId = null,
        public ?string $originPagePath = null,
        public ?string $ctaId = null,
        public ?string $ctaSource = null,
        public ?string $ctaText = null,
        public ?string $sectionId = null,
        public ?int $sectionPosition = null,
        public ?string $serviceId = null,
        public ?string $landingPage = null,
        public ?string $source = null,
        public ?string $referrer = null,
        public array $utm = [],
        public ?string $clientId = null,
        public array $journey = [],
        public ?string $heardFrom = null,
    ) {
    }

    /**
     * Повтор с тем же Idempotency-Key допустим, только если совпадает содержание.
     * Метаданные аналитики между попытками могут меняться и в сверку не входят.
     */
    public function sourceGroup(): ?string
    {
        return SourceGroup::classify($this->source, $this->utm['utm_source'] ?? null, $this->referrer, $this->utm['utm_medium'] ?? null);
    }

    public function contentHash(): string
    {
        return hash('sha256', json_encode([$this->name, $this->contact, $this->message ?? ''], \JSON_UNESCAPED_UNICODE | \JSON_THROW_ON_ERROR));
    }
}
