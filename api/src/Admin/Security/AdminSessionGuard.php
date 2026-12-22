<?php

declare(strict_types=1);

namespace App\Admin\Security;

use Symfony\Component\EventDispatcher\Attribute\AsEventListener;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpKernel\Event\RequestEvent;
use Symfony\Component\HttpKernel\KernelEvents;
use Symfony\Component\Security\Http\Event\LogoutEvent;

/**
 * Защита сессии админки до firewall (он слушает kernel.request с приоритетом 8):
 * - запросы с изменением данных принимаются только с Origin админки (вдобавок к SameSite=Strict);
 * - сессия сбрасывается после 30 минут бездействия и через 12 часов после входа; дальше вход восстанавливает
 *   cookie «запомнить меня» (security.yaml, 30 дней), без неё — 401.
 */
final class AdminSessionGuard
{
    public const IDLE_SECONDS = 30 * 60;
    public const MAX_AGE_SECONDS = 12 * 60 * 60;

    /** @param list<string> $adminOrigins */
    public function __construct(private readonly array $adminOrigins)
    {
    }

    #[AsEventListener(event: KernelEvents::REQUEST, priority: 9)]
    public function onRequest(RequestEvent $event): void
    {
        $request = $event->getRequest();
        if (!$event->isMainRequest() || !str_starts_with($request->getPathInfo(), '/api/admin/')) {
            return;
        }

        $origin = $request->headers->get('Origin');
        if (!$request->isMethodSafe() && null !== $origin && !\in_array($origin, $this->adminOrigins, true)) {
            $event->setResponse(new JsonResponse(['success' => false, 'error' => 'forbidden_origin'], 403));

            return;
        }

        if (!$request->hasPreviousSession()) {
            return;
        }
        $session = $request->getSession();
        $session->start();
        $meta = $session->getMetadataBag();
        $now = time();
        if ($now - $meta->getLastUsed() > self::IDLE_SECONDS || $now - $meta->getCreated() > self::MAX_AGE_SECONDS) {
            $session->invalidate();
        }
    }

    /** Выход — 204 без тела вместо редиректа. */
    #[AsEventListener(event: LogoutEvent::class, dispatcher: 'security.event_dispatcher.admin')]
    public function onLogout(LogoutEvent $event): void
    {
        $event->setResponse(new JsonResponse(null, 204));
    }
}
