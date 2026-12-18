<?php

declare(strict_types=1);

namespace App\Lead;

/**
 * Заявка не принята: ответ без lead_id и без признака успеха.
 * В сообщение и поля не попадают значения из запроса.
 */
final class LeadRejected extends \RuntimeException
{
    /**
     * @param array<string, string> $fields поле => код ошибки
     */
    public function __construct(
        public readonly int $status,
        public readonly string $error,
        public readonly array $fields = [],
    ) {
        parent::__construct($error);
    }
}
