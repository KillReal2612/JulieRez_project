<?php

declare(strict_types=1);

namespace App\Admin\Controller;

use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Core\User\UserInterface;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

/**
 * Вход и выход обрабатывает firewall `admin` (config/packages/security.yaml), маршруты нужны для путей.
 */
final class AdminAuthController
{
    /** POST {"login": "…", "password": "…"} → 200 {"login"}; 401 invalid_credentials; 429 too_many_attempts. */
    #[Route('/api/admin/login', name: 'api_admin_login', methods: ['POST'])]
    public function login(): never
    {
        throw new \LogicException('Обрабатывается json_login.');
    }

    /** POST → 204, сессия уничтожена. */
    #[Route('/api/admin/logout', name: 'api_admin_logout', methods: ['POST'])]
    public function logout(): never
    {
        throw new \LogicException('Обрабатывается logout firewall.');
    }

    /** Кто вошёл: SPA проверяет сессию при загрузке. */
    #[Route('/api/admin/me', name: 'api_admin_me', methods: ['GET'])]
    public function me(#[CurrentUser] UserInterface $user): JsonResponse
    {
        return new JsonResponse(['login' => $user->getUserIdentifier()]);
    }
}
