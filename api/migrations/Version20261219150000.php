<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use App\Lead\SourceGroup;
use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * Источник заявки — группа или «группа:метка» (App\Lead\SourceGroup): job_chats:mari_vacancies, influencer:danya_volk;
 * новые площадки TikTok, YouTube, Max, Pinterest, Email, Офлайн. Поле «Что за задача» у услуги «Отдельная задача».
 *
 * Пересчитываются только заявки с меткой или переходом с сайта, у которых группа совпадает с прежним правилом
 * (job_chats, influencer, other): источник, выбранный в админке вручную для заявки без меток, не трогаем.
 */
final class Version20261219150000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Заявки: source_group VARCHAR(64) с меткой источника, lead.service_note';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('ALTER TABLE lead ALTER source_group TYPE VARCHAR(64)');
        $this->addSql('ALTER TABLE lead ADD service_note VARCHAR(200) DEFAULT NULL');

        $rows = $this->connection->fetchAllAssociative(
            "SELECT id, source, referrer, utm_source, utm_medium, source_group FROM lead
             WHERE source_group IN ('job_chats', 'influencer', 'other') AND (utm_source IS NOT NULL OR referrer IS NOT NULL)",
        );
        foreach ($rows as $row) {
            $group = SourceGroup::classify($row['source'], $row['utm_source'], $row['referrer'], $row['utm_medium']);
            if (null !== $group && $group !== $row['source_group']) {
                $this->addSql('UPDATE lead SET source_group = ? WHERE id = ?', [$group, $row['id']]);
            }
        }
    }

    public function down(Schema $schema): void
    {
        // Прежний код знает только группы: метку убираем, новые площадки — в «Другое».
        $this->addSql("UPDATE lead SET source_group = split_part(source_group, ':', 1) WHERE source_group LIKE '%:%'");
        $this->addSql("UPDATE lead SET source_group = 'other' WHERE source_group IN ('tiktok', 'youtube', 'max', 'pinterest', 'email', 'offline')");
        $this->addSql("UPDATE lead SET source_group = 'other' WHERE source_group = 'referral' AND utm_medium IS NOT NULL");
        $this->addSql('ALTER TABLE lead DROP service_note');
        $this->addSql('ALTER TABLE lead ALTER source_group TYPE VARCHAR(16)');
    }
}
