<?php

declare(strict_types=1);

namespace App\EventListener;

use Symfony\Component\EventDispatcher\Attribute\AsEventListener;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpKernel\Event\ExceptionEvent;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Symfony\Component\HttpKernel\KernelEvents;

/**
 * Ошибки под /api — JSON без подробностей и без признака успеха.
 * Приоритет ниже логирования ошибок Symfony (0), но выше HTML-страницы ошибки (-128).
 */
#[AsEventListener(event: KernelEvents::EXCEPTION, priority: -64)]
final class ApiExceptionListener
{
    public function __invoke(ExceptionEvent $event): void
    {
        if (!str_starts_with($event->getRequest()->getPathInfo(), '/api/')) {
            return;
        }

        $exception = $event->getThrowable();
        $status = $exception instanceof HttpExceptionInterface ? $exception->getStatusCode() : 500;
        $error = match ($status) {
            404 => 'not_found',
            405 => 'method_not_allowed',
            default => $status >= 500 ? 'server_error' : 'bad_request',
        };

        $response = new JsonResponse(['success' => false, 'error' => $error], $status);
        if ($exception instanceof HttpExceptionInterface) {
            $response->headers->add($exception->getHeaders());
        }
        $event->setResponse($response);
    }
}
