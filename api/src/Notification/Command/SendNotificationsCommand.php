<?php

declare(strict_types=1);

namespace App\Notification\Command;

use App\Notification\LeadNotifier;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Output\OutputInterface;

/** Досылает уведомления, которые не ушли сразу после заявки. На сервере — cron раз в 5 минут (deploy/README.md). */
#[AsCommand(name: 'app:notify:send', description: 'Отправить неотправленные уведомления о заявках')]
final class SendNotificationsCommand
{
    public function __construct(private readonly LeadNotifier $notifier)
    {
    }

    public function __invoke(OutputInterface $output): int
    {
        $sent = $this->notifier->flush();
        if ($sent > 0) {
            $output->writeln("Уведомление отправлено, заявок в нём: {$sent}");
        }

        return Command::SUCCESS;
    }
}
