<?php

declare(strict_types=1);

namespace App\Site;

use Doctrine\DBAL\Connection;

/**
 * Зимнее оформление сайта (Winter Edition): глобальный выключатель и необязательные даты показа.
 * Даты — московские, включительно: с starts_on 00:00 до конца ends_on. Без дат — пока включено.
 * Посетитель может выключить снег у себя (localStorage на сайте) — здесь только глобальное решение.
 */
final class WinterSettings
{
    public const KEY = 'winter';
    public const TIMEZONE = 'Europe/Moscow';
    private const DATE = '/^\d{4}-\d{2}-\d{2}$/';

    public function __construct(private readonly Connection $db)
    {
    }

    /** @return array{enabled: bool, starts_on: ?string, ends_on: ?string, updated_at: ?string, updated_by: ?string} */
    public function load(): array
    {
        $row = $this->db->fetchAssociative('SELECT value, updated_at, updated_by FROM site_setting WHERE name = ?', [self::KEY]);
        $value = false === $row ? [] : (json_decode((string) $row['value'], true) ?: []);

        return [
            'enabled' => true === ($value['enabled'] ?? false),
            'starts_on' => \is_string($value['starts_on'] ?? null) ? $value['starts_on'] : null,
            'ends_on' => \is_string($value['ends_on'] ?? null) ? $value['ends_on'] : null,
            'updated_at' => false === $row ? null : (new \DateTimeImmutable($row['updated_at']))->setTimezone(new \DateTimeZone('UTC'))->format(\DATE_ATOM),
            'updated_by' => false === $row ? null : $row['updated_by'],
        ];
    }

    /**
     * @param array<string, mixed> $data {enabled: bool, starts_on: ?Y-m-d, ends_on: ?Y-m-d}
     *
     * @return array{0: array{enabled: bool, starts_on: ?string, ends_on: ?string}, 1: array<string, string>}
     */
    public static function parse(array $data): array
    {
        $errors = [];
        $enabled = $data['enabled'] ?? null;
        if (!\is_bool($enabled)) {
            $errors['enabled'] = 'required';
        }
        $dates = [];
        foreach (['starts_on', 'ends_on'] as $key) {
            $value = $data[$key] ?? null;
            if (null === $value || '' === $value) {
                $dates[$key] = null;
                continue;
            }
            $date = \is_string($value) && preg_match(self::DATE, $value) ? \DateTimeImmutable::createFromFormat('!Y-m-d', $value) : false;
            if (false === $date || $date->format('Y-m-d') !== $value || $date->format('Y') < 2020 || $date->format('Y') > 2100) {
                $errors[$key] = 'invalid';
            }
            $dates[$key] = $value;
        }
        if (!isset($errors['starts_on'], $errors['ends_on']) && null !== $dates['starts_on'] && null !== $dates['ends_on'] && $dates['ends_on'] < $dates['starts_on']) {
            $errors['ends_on'] = 'before_start';
        }

        return [['enabled' => true === $enabled, 'starts_on' => $dates['starts_on'], 'ends_on' => $dates['ends_on']], $errors];
    }

    /** @param array{enabled: bool, starts_on: ?string, ends_on: ?string} $value */
    public function save(array $value, string $updatedBy): void
    {
        $this->db->executeStatement(
            'INSERT INTO site_setting (name, value, updated_at, updated_by) VALUES (:name, :value, now(), :by)
             ON CONFLICT (name) DO UPDATE SET value = EXCLUDED.value, updated_at = EXCLUDED.updated_at, updated_by = EXCLUDED.updated_by',
            ['name' => self::KEY, 'value' => json_encode($value, \JSON_THROW_ON_ERROR), 'by' => $updatedBy],
        );
    }

    /** @param array{enabled: bool, starts_on: ?string, ends_on: ?string} $value */
    public static function isActive(array $value, \DateTimeImmutable $now): bool
    {
        if (!$value['enabled']) {
            return false;
        }
        $today = $now->setTimezone(new \DateTimeZone(self::TIMEZONE))->format('Y-m-d');

        return (null === $value['starts_on'] || $today >= $value['starts_on'])
            && (null === $value['ends_on'] || $today <= $value['ends_on']);
    }
}
