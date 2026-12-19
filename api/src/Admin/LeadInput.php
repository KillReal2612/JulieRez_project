<?php

declare(strict_types=1);

namespace App\Admin;

use App\Entity\Lead;
use App\Lead\SourceGroup;

/**
 * Поля заявки, которые админка заводит и правит сама: POST /api/admin/leads и PATCH /api/admin/leads/{id}.
 * Ограничения те же, что у формы сайта (App\Lead\LeadRequestParser).
 */
final class LeadInput
{
    public const FIELDS = ['status', 'name', 'contact', 'message', 'heard_from', 'service_id', 'service_note', 'source_group', 'created_at'];

    private const NAME_MAX = 80;
    private const CONTACT_MIN = 3;
    private const CONTACT_MAX = 200;
    private const MESSAGE_MAX = 3000;
    private const HEARD_FROM_MAX = 200;
    private const SERVICE_NOTE_MAX = 200;

    /** Дата обращения в поле datetime-local, московское время: 2026-12-18T14:05 */
    private const DATETIME = '/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/';

    /**
     * Только переданные поля; на создание имя и контакт обязательны.
     *
     * @param array<string, mixed> $data
     *
     * @return array{0: array<string, mixed>, 1: array<string, string>} [поля, ошибки]
     */
    public static function parse(array $data, bool $create): array
    {
        $fields = $errors = [];

        if ($create || \array_key_exists('name', $data)) {
            $name = self::line($data['name'] ?? null);
            if ('' === $name) {
                $errors['name'] = 'required';
            } elseif (mb_strlen($name) > self::NAME_MAX) {
                $errors['name'] = 'too_long';
            }
            $fields['name'] = $name;
        }
        if ($create || \array_key_exists('contact', $data)) {
            $contact = self::line($data['contact'] ?? null);
            if ('' === $contact) {
                $errors['contact'] = 'required';
            } elseif (mb_strlen($contact) < self::CONTACT_MIN) {
                $errors['contact'] = 'too_short';
            } elseif (mb_strlen($contact) > self::CONTACT_MAX) {
                $errors['contact'] = 'too_long';
            }
            $fields['contact'] = $contact;
        }
        if (\array_key_exists('message', $data)) {
            $message = $data['message'];
            if (null !== $message && !\is_string($message)) {
                $errors['message'] = 'invalid';
            } else {
                $message = self::multiline($message);
                if (mb_strlen($message) > self::MESSAGE_MAX) {
                    $errors['message'] = 'too_long';
                }
                $fields['message'] = '' === $message ? null : $message;
            }
        }
        foreach (['heard_from' => self::HEARD_FROM_MAX, 'service_note' => self::SERVICE_NOTE_MAX] as $key => $max) {
            if (!\array_key_exists($key, $data)) {
                continue;
            }
            $value = $data[$key];
            if (null !== $value && !\is_string($value)) {
                $errors[$key] = 'invalid';
            } else {
                $text = self::line($value);
                if (mb_strlen($text) > $max) {
                    $errors[$key] = 'too_long';
                }
                $fields[$key] = '' === $text ? null : $text;
            }
        }
        if (\array_key_exists('status', $data) || $create) {
            $status = $data['status'] ?? Lead::STATUS_NEW;
            \in_array($status, Lead::STATUSES, true) ? $fields['status'] = $status : $errors['status'] = 'invalid';
        }
        $allowed = [
            'service_id' => static fn (string $v): bool => isset(Labels::SERVICES[$v]),
            'source_group' => SourceGroup::isValid(...),
        ];
        foreach ($allowed as $key => $valid) {
            if (!\array_key_exists($key, $data)) {
                continue;
            }
            $value = $data[$key];
            if (null === $value || '' === $value) {
                $fields[$key] = null;
            } elseif (\is_string($value) && $valid($value)) {
                $fields[$key] = $value;
            } else {
                $errors[$key] = 'invalid';
            }
        }
        // «Что за задача» — только у «Отдельной задачи»: при смене услуги подпись убираем
        if (\array_key_exists('service_id', $fields) && 'single' !== $fields['service_id']) {
            $fields['service_note'] = null;
        }
        if (\array_key_exists('created_at', $data)) {
            $createdAt = self::moscow($data['created_at']);
            null === $createdAt ? $errors['created_at'] = 'invalid' : $fields['created_at'] = $createdAt;
        }

        return [$fields, $errors];
    }

    /** Московское «2026-12-18T14:05» → UTC; не раньше 2020 года и не позже текущей минуты. */
    private static function moscow(mixed $value): ?\DateTimeImmutable
    {
        if (!\is_string($value) || !preg_match(self::DATETIME, $value)) {
            return null;
        }
        $date = \DateTimeImmutable::createFromFormat('!Y-m-d\TH:i', $value, new \DateTimeZone(Labels::TIMEZONE));
        if (false === $date || $date->format('Y-m-d\TH:i') !== $value) {
            return null;
        }
        $date = $date->setTimezone(new \DateTimeZone('UTC'));
        $now = new \DateTimeImmutable('now', new \DateTimeZone('UTC'));

        return $date->getTimestamp() < strtotime('2020-01-01T00:00:00Z') || $date > $now->modify('+1 minute') ? null : $date;
    }

    /** Однострочный текст, как в форме сайта: управляющие символы и повторные пробелы → один пробел. */
    private static function line(mixed $value): string
    {
        if (!\is_string($value)) {
            return '';
        }

        return trim((string) preg_replace(['/[\x00-\x1F\x7F]/u', '/\s+/u'], ' ', $value));
    }

    private static function multiline(?string $value): string
    {
        return null === $value ? '' : trim((string) preg_replace(['/\r\n?/u', '/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u'], ["\n", ''], $value));
    }
}
