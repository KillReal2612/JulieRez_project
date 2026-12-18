<?php

declare(strict_types=1);

namespace App\Notification;

use Psr\Log\LoggerInterface;
use Symfony\Component\EventDispatcher\Attribute\AsEventListener;
use Symfony\Component\HttpKernel\Event\TerminateEvent;
use Symfony\Component\HttpKernel\KernelEvents;

/**
 * Уведомление уходит после ответа посетителю (kernel.terminate, php-fpm уже отдал ответ):
 * форма не ждёт почту, а сбой почты не влияет на заявку. Что не ушло — дошлёт `app:notify:send`.
 */
final class NotifyAfterLeadListener
{
    public function __construct(private readonly LeadNotifier $notifier, private readonly LoggerInterface $logger)
    {
    }

    #[AsEventListener(event: KernelEvents::TERMINATE)]
    public function onTerminate(TerminateEvent $event): void
    {
        if ('api_leads_create' !== $event->getRequest()->attributes->get('_route') || 201 !== $event->getResponse()->getStatusCode()) {
            return;
        }
        try {
            $this->notifier->flush();
        } catch (\Throwable $e) {
            $this->logger->error('Очередь уведомлений: {error}', ['error' => $e::class.': '.$e->getMessage()]);
        }
    }
}
