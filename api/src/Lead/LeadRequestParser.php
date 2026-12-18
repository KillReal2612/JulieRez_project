<?php

declare(strict_types=1);

namespace App\Lead;

use Symfony\Component\HttpFoundation\Request;

/**
 * Разбор POST /api/leads (JSON или form-data) — api/README.md, SEO_SPEC §8.
 *
 * Поля формы проверяются строго: ошибка → 422. Метаданные (контекст обращения,
 * атрибуция) недоверенные: неизвестное или битое значение превращается в null,
 * заявка при этом принимается.
 */
final class LeadRequestParser
{
    public function __construct(private readonly JourneyParser $journey = new JourneyParser())
    {
    }

    public const MAX_BODY_BYTES = 65536;

    private const SLUG = '/^[a-z0-9][a-z0-9_-]*$/';
    private const PATH = '#^/[A-Za-z0-9/_.~%-]*$#';
    private const ORIGIN = '#^https?://[A-Za-z0-9.-]+(:\d{1,5})?$#';
    private const UUID = '/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/';

    public function parse(Request $request): LeadSubmission
    {
        $data = $this->payload($request);
        $key = $this->idempotencyKey($request);

        if ('' !== ($this->line($data['company'] ?? null) ?? '')) {
            throw new LeadRejected(422, 'rejected');
        }

        $errors = [];
        $name = $this->line($data['name'] ?? null);
        if (null === $name || '' === $name) {
            $errors['name'] = 'required';
        } elseif (mb_strlen($name) > 80) {
            $errors['name'] = 'too_long';
        }

        $contact = $this->line($data['contact'] ?? null);
        if (null === $contact || '' === $contact) {
            $errors['contact'] = 'required';
        } elseif (mb_strlen($contact) < 3) {
            $errors['contact'] = 'too_short';
        } elseif (mb_strlen($contact) > 200) {
            $errors['contact'] = 'too_long';
        }

        $message = $this->multiline($data['message'] ?? null);
        if (\array_key_exists('message', $data) && null !== $data['message'] && null === $message) {
            $errors['message'] = 'invalid';
        } elseif (null !== $message && mb_strlen($message) > 3000) {
            $errors['message'] = 'too_long';
        }

        $heardFrom = $this->line($data['heard_from'] ?? null);
        if (\array_key_exists('heard_from', $data) && null !== $data['heard_from'] && null === $heardFrom) {
            $errors['heard_from'] = 'invalid';
        } elseif (null !== $heardFrom && mb_strlen($heardFrom) > 200) {
            $errors['heard_from'] = 'too_long';
        }

        $consent = $data['consent'] ?? null;
        if ('yes' !== $consent && true !== $consent) {
            $errors['consent'] = 'required';
        }

        $page = $this->path($data['page'] ?? null);
        if (null === $page) {
            $errors['page'] = 'invalid';
        }

        if ($errors) {
            throw new LeadRejected(422, 'validation_failed', $errors);
        }

        $utm = [];
        $rawUtm = \is_array($data['utm'] ?? null) ? $data['utm'] : [];
        foreach (LeadDictionary::UTM_KEYS as $utmKey) {
            $utm[$utmKey] = $this->limited($this->line($rawUtm[$utmKey] ?? null), 256);
        }

        return new LeadSubmission(
            name: $name,
            contact: $contact,
            message: '' === $message ? null : $message,
            page: $page,
            idempotencyKey: $key,
            formId: $this->oneOf($data['form_id'] ?? null, LeadDictionary::FORM_IDS),
            formType: $this->oneOf($data['form_type'] ?? null, LeadDictionary::FORM_TYPES),
            originPageId: $this->slug($data['origin_page_id'] ?? null, 128),
            originPagePath: $this->path($data['origin_page_path'] ?? null),
            ctaId: $this->slug($data['cta_id'] ?? null, 128),
            ctaSource: $this->oneOf($data['cta_source'] ?? null, LeadDictionary::CTA_SOURCES),
            ctaText: $this->oneOf($this->line($data['cta_text'] ?? null), LeadDictionary::CTA_TEXTS),
            sectionId: $this->slug($data['section_id'] ?? null, 128),
            sectionPosition: $this->position($data['section_position'] ?? null),
            serviceId: $this->oneOf($data['service_id'] ?? null, LeadDictionary::SERVICE_IDS),
            landingPage: $this->path($data['landing_page'] ?? null),
            source: $this->limited($this->line($data['source'] ?? null), 256),
            referrer: $this->origin($data['referrer'] ?? null),
            utm: $utm,
            clientId: $this->clientId($data['client_id'] ?? null),
            journey: $this->journey->parse($data['journey'] ?? null),
            heardFrom: '' === $heardFrom ? null : $heardFrom,
        );
    }

    /** @return array<string, mixed> */
    private function payload(Request $request): array
    {
        $body = $request->getContent();
        if (\strlen($body) > self::MAX_BODY_BYTES) {
            throw new LeadRejected(413, 'payload_too_large');
        }

        $format = $request->getContentTypeFormat();
        if ('json' === $format) {
            try {
                $data = json_decode($body, true, 8, \JSON_THROW_ON_ERROR);
            } catch (\JsonException) {
                throw new LeadRejected(400, 'invalid_json');
            }
            if (!\is_array($data) || array_is_list($data) && [] !== $data) {
                throw new LeadRejected(400, 'invalid_json');
            }

            return $data;
        }
        if ('form' === $format) {
            return $request->request->all();
        }

        throw new LeadRejected(415, 'unsupported_media_type');
    }

    private function idempotencyKey(Request $request): ?string
    {
        $key = $request->headers->get('Idempotency-Key');
        if (null === $key || '' === $key) {
            return null;
        }
        $key = strtolower(trim($key));
        if (!preg_match(self::UUID, $key)) {
            throw new LeadRejected(400, 'invalid_idempotency_key');
        }

        return $key;
    }

    /** Однострочный текст: управляющие символы → пробел, повторные пробелы схлопываются. */
    private function line(mixed $value): ?string
    {
        if (\is_int($value)) {
            $value = (string) $value;
        }
        if (!\is_string($value)) {
            return null;
        }
        $value = preg_replace(['/[\x00-\x1F\x7F]/u', '/\s+/u'], ' ', $value);

        return null === $value ? null : trim($value);
    }

    /** Многострочный текст: сохраняем переносы строк и табуляцию. */
    private function multiline(mixed $value): ?string
    {
        if (!\is_string($value)) {
            return null;
        }
        $value = preg_replace(['/\r\n?/u', '/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u'], ["\n", ''], $value);

        return null === $value ? null : trim($value);
    }

    private function limited(?string $value, int $max): ?string
    {
        return null === $value || '' === $value || mb_strlen($value) > $max ? null : $value;
    }

    /** @param list<string> $allowed */
    private function oneOf(mixed $value, array $allowed): ?string
    {
        return \is_string($value) && \in_array($value, $allowed, true) ? $value : null;
    }

    private function slug(mixed $value, int $max): ?string
    {
        return \is_string($value) && \strlen($value) <= $max && preg_match(self::SLUG, $value) ? $value : null;
    }

    private function path(mixed $value): ?string
    {
        return \is_string($value) && \strlen($value) <= 255 && preg_match(self::PATH, $value) ? $value : null;
    }

    private function origin(mixed $value): ?string
    {
        return \is_string($value) && \strlen($value) <= 255 && preg_match(self::ORIGIN, $value) ? $value : null;
    }

    private function position(mixed $value): ?int
    {
        if (\is_string($value) && preg_match('/^\d{1,3}$/', $value)) {
            $value = (int) $value;
        }

        return \is_int($value) && $value >= 1 && $value <= 100 ? $value : null;
    }

    private function clientId(mixed $value): ?string
    {
        if (\is_int($value) && $value > 0) {
            $value = (string) $value;
        }

        return \is_string($value) && preg_match('/^\d{1,64}$/', $value) ? $value : null;
    }
}
