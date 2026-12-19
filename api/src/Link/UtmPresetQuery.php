<?php

declare(strict_types=1);

namespace App\Link;

use Doctrine\DBAL\Connection;
use Doctrine\DBAL\ParameterType;
use Doctrine\DBAL\Types\Types;

/**
 * Свои кнопки «UTM и ссылки» (App\Entity\UtmPreset): список, добавление, удаление. Только DBAL.
 */
final class UtmPresetQuery
{
    public const KINDS = ['source', 'medium', 'campaign', 'content', 'term'];
    public const GROUPS = ['social', 'work', 'job_chats', 'influencer', 'other'];
    /** Сколько своих кнопок всего — защита от случайного засорения. */
    public const LIMIT = 300;

    private const COLUMNS = 'id, kind, label, value, medium, source_group, slug, scope, dated';
    private const LABEL_MAX = 40;
    /** Метка: латиница строчными, цифры, «_», «-», «.». */
    private const VALUE = '/^[a-z0-9][a-z0-9_.\-]{0,99}$/';
    /** Код формата: без «_» — иначе не разобрать «формат_ГГ_ММ_ДД». */
    private const FORMAT = '/^[a-z][a-z0-9]{0,23}$/';
    private const SCOPE = '/^[a-z]{1,16}$/';
    /** Коды, занятые в разборе контента: приставки площадок блогера и отметка QR. */
    private const FORMAT_RESERVED = ['qr', 'tg', 'inst', 'vk', 'yt', 'threads', 'dzen', 'tiktok', 'max'];

    public function __construct(private readonly Connection $db)
    {
    }

    /** @return list<array<string, mixed>> */
    public function list(): array
    {
        return array_map(self::item(...), $this->db->fetchAllAssociative('SELECT '.self::COLUMNS.' FROM utm_preset ORDER BY id'));
    }

    /**
     * @param array<string, mixed> $data
     *
     * @return array{0: array<string, mixed>, 1: array<string, string>} [поля, ошибки]
     */
    public static function parse(array $data): array
    {
        $errors = [];
        $kind = $data['kind'] ?? null;
        if (!\is_string($kind) || !\in_array($kind, self::KINDS, true)) {
            return [[], ['kind' => 'invalid']];
        }
        $label = \is_string($data['label'] ?? null) ? trim((string) preg_replace('/\s+/u', ' ', $data['label'])) : '';
        if ('' === $label || preg_match('/[\x00-\x1F\x7F]/u', $label)) {
            $errors['label'] = 'required';
        } elseif (mb_strlen($label) > self::LABEL_MAX) {
            $errors['label'] = 'too_long';
        }
        $value = \is_string($data['value'] ?? null) ? mb_strtolower(trim($data['value'])) : '';
        if ('' === $value) {
            $errors['value'] = 'required';
        } elseif ('content' === $kind ? !preg_match(self::FORMAT, $value) || \in_array($value, self::FORMAT_RESERVED, true) : !preg_match(self::VALUE, $value)) {
            $errors['value'] = 'invalid';
        }
        $fields = ['kind' => $kind, 'label' => $label, 'value' => $value, 'medium' => null, 'source_group' => null, 'slug' => null, 'scope' => null, 'dated' => true];

        if ('source' === $kind) {
            $medium = \is_string($data['medium'] ?? null) ? mb_strtolower(trim($data['medium'])) : '';
            preg_match(self::VALUE, $medium) ? $fields['medium'] = $medium : $errors['medium'] = '' === $medium ? 'required' : 'invalid';
            $group = $data['source_group'] ?? null;
            \in_array($group, self::GROUPS, true) ? $fields['source_group'] = $group : $errors['source_group'] = 'invalid';
            $slug = \is_string($data['slug'] ?? null) ? mb_strtolower(trim($data['slug'])) : '';
            if ('' !== $slug) {
                preg_match('/^[a-z0-9](?:[a-z0-9-]{0,18}[a-z0-9])?$/', $slug) ? $fields['slug'] = $slug : $errors['slug'] = 'invalid';
            }
        }
        if ('content' === $kind) {
            $scope = $data['scope'] ?? null;
            if (null !== $scope && '' !== $scope) {
                \is_string($scope) && preg_match(self::SCOPE, $scope) ? $fields['scope'] = $scope : $errors['scope'] = 'invalid';
            }
            if (\array_key_exists('dated', $data)) {
                \is_bool($data['dated']) ? $fields['dated'] = $data['dated'] : $errors['dated'] = 'invalid';
            }
        }

        return [$fields, $errors];
    }

    /**
     * @param array<string, mixed> $fields из parse()
     *
     * @return array<string, mixed>|string кнопка или ошибка: exists — такая уже есть, limit — слишком много
     */
    public function create(array $fields): array|string
    {
        if ((int) $this->db->fetchOne('SELECT count(*) FROM utm_preset') >= self::LIMIT) {
            return 'limit';
        }
        $exists = $this->db->fetchOne(
            'SELECT 1 FROM utm_preset WHERE kind = ? AND value = ? AND COALESCE(scope, \'\') = ?',
            [$fields['kind'], $fields['value'], $fields['scope'] ?? ''],
        );
        if (false !== $exists) {
            return 'exists';
        }
        $id = $this->db->fetchOne(
            'INSERT INTO utm_preset (kind, label, value, medium, source_group, slug, scope, dated, created_at)
             VALUES (:kind, :label, :value, :medium, :source_group, :slug, :scope, :dated, :created_at) RETURNING id',
            $fields + ['created_at' => new \DateTimeImmutable('now', new \DateTimeZone('UTC'))],
            ['dated' => ParameterType::BOOLEAN, 'created_at' => Types::DATETIMETZ_IMMUTABLE],
        );

        return self::item(['id' => $id] + $fields);
    }

    public function delete(int $id): bool
    {
        return 1 === $this->db->executeStatement('DELETE FROM utm_preset WHERE id = ?', [$id], [ParameterType::INTEGER]);
    }

    /** @param array<string, mixed> $row */
    private static function item(array $row): array
    {
        return [
            'id' => (int) $row['id'],
            'kind' => $row['kind'],
            'label' => $row['label'],
            'value' => $row['value'],
            'medium' => $row['medium'],
            'source_group' => $row['source_group'],
            'slug' => $row['slug'],
            'scope' => $row['scope'],
            'dated' => (bool) $row['dated'],
        ];
    }
}
