<?php

declare(strict_types=1);

namespace App\Controller;

use App\Site\WinterSettings;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\Routing\Attribute\Route;

/**
 * Публичные настройки оформления для сайта. Без сессии и cookie.
 * Сайт статический и спрашивает не чаще раза в 10 минут (site/src/scripts/winter.ts, запрос с перепроверкой);
 * max-age — для промежуточных кэшей, если появятся.
 */
final class SiteController
{
    public function __construct(private readonly WinterSettings $winter)
    {
    }

    #[Route('/api/site/winter', name: 'api_site_winter', methods: ['GET', 'HEAD'])]
    public function winter(): JsonResponse
    {
        $settings = $this->winter->load();
        $response = new JsonResponse(['active' => WinterSettings::isActive($settings, new \DateTimeImmutable())]);
        $response->setPublic();
        $response->setMaxAge(300);

        return $response;
    }
}
