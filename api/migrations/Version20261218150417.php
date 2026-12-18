<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * Раздел админки «Оформление»: настройки сайта (зимняя тема). Только добавление таблицы.
 */
final class Version20261218150417 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Настройки сайта: site_setting';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('CREATE TABLE site_setting (name VARCHAR(64) NOT NULL, value JSONB NOT NULL, updated_at TIMESTAMP(0) WITH TIME ZONE NOT NULL, updated_by VARCHAR(64) DEFAULT NULL, PRIMARY KEY (name))');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('DROP TABLE site_setting');
    }
}
