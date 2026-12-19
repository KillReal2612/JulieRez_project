<?php

declare(strict_types=1);

namespace App\Link\Command;

use App\Link\ShortLinkMarkers;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Output\OutputInterface;

/** Пересобирает файлы-маркеры коротких ссылок для nginx из базы. Запускается в deploy/server/deploy.sh. */
#[AsCommand(name: 'app:links:sync', description: 'Пересобрать файлы-маркеры коротких ссылок для nginx')]
final class SyncShortLinkMarkersCommand
{
    public function __construct(private readonly ShortLinkMarkers $markers)
    {
    }

    public function __invoke(OutputInterface $output): int
    {
        if (!$this->markers->enabled()) {
            $output->writeln('SHORTLINK_MARKERS_DIR не задан — маркеры коротких ссылок не ведутся');

            return Command::SUCCESS;
        }
        ['added' => $added, 'removed' => $removed] = $this->markers->sync();
        $output->writeln("Маркеры коротких ссылок: добавлено {$added}, удалено {$removed}");

        return Command::SUCCESS;
    }
}
