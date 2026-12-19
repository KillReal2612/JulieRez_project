<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * Новые группы источника заявок (схема UTM Юли, 2026-12-19): чаты вакансий (utm_medium=job_chat),
 * блогеры (utm_medium=influencer_*), Threads. Пересчитываются только заявки, которые раньше попали в «Другое».
 */
final class Version20261219120000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Источники заявок: группы job_chats, influencer, threads';
    }

    public function up(Schema $schema): void
    {
        $this->addSql(<<<'SQL'
            UPDATE lead SET source_group = CASE
                WHEN lower(trim(utm_medium)) = 'job_chat' THEN 'job_chats'
                WHEN lower(trim(utm_medium)) LIKE 'influencer%' THEN 'influencer'
                WHEN lower(trim(utm_source)) ~ '^threads\M' THEN 'threads'
                ELSE source_group END
            WHERE source_group = 'other'
            SQL);
    }

    public function down(Schema $schema): void
    {
        $this->addSql("UPDATE lead SET source_group = 'other' WHERE source_group IN ('job_chats', 'influencer', 'threads')");
    }
}
