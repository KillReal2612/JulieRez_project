<?php

declare(strict_types=1);

namespace App\Admin;

/**
 * Подписи для CSV. Админка показывает те же подписи (admin/src/app/core/labels.ts) — менять вместе.
 */
final class Labels
{
    public const STATUSES = ['new' => 'Новая', 'in_progress' => 'В работе', 'closed' => 'Закрыта'];

    /** Форматы из site/src/components/services/Formats.astro */
    public const SERVICES = [
        'consult' => 'Консультация',
        'audit' => 'Аудит проекта',
        'strategy' => 'Разработка стратегии',
        'support' => 'Стратегия + сопровождение',
        'manage' => 'Управление проектом',
        'single' => 'Отдельная задача',
    ];

    /** Причина удаления заявки (журнал lead_deletion). */
    public const DELETE_REASONS = [
        'withdrawn' => 'Отзыв согласия или просьба клиента',
        'expired' => 'Истёк срок хранения',
        'spam' => 'Спам или тестовая заявка',
    ];

    /** Время в админке и выгрузке — московское (решение 2026-12-18). */
    public const TIMEZONE = 'Europe/Moscow';
}
