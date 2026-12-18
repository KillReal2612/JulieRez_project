<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * Необязательное поле формы «Откуда вы обо мне узнали?» — свободный ввод, со слов клиента.
 */
final class Version20261218000703 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Форма: lead.heard_from';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('ALTER TABLE lead ADD heard_from VARCHAR(200) DEFAULT NULL');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE lead DROP heard_from');
    }
}
