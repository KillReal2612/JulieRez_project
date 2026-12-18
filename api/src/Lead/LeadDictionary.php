<?php

declare(strict_types=1);

namespace App\Lead;

/**
 * Закрытые наборы значений из docs/ANALYTICS_MAP.md (разделы 3 и 5).
 * Значение вне набора не ломает заявку: поле сохраняется как NULL.
 * При добавлении кнопки, формы или формата обновлять карту и этот класс вместе.
 */
final class LeadDictionary
{
    public const FORM_IDS = ['contact_modal', 'contact_inline'];

    public const FORM_TYPES = ['inline', 'modal'];

    public const CTA_SOURCES = ['header', 'mobile_menu', 'formats', 'match', '404', 'inline_form', 'modal_direct'];

    public const CTA_TEXTS = ['Обсудить задачу', 'Обсудить формат', 'Обсудить проект', 'Оставить заявку'];

    public const SERVICE_IDS = ['consult', 'audit', 'strategy', 'support', 'manage', 'single'];

    public const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
}
