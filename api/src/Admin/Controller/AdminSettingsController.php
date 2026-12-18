<?php

declare(strict_types=1);

namespace App\Admin\Controller;

use App\Site\WinterSettings;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Core\User\UserInterface;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

/** Раздел «Оформление»: зимняя тема сайта. Доступ — ROLE_ADMIN (access_control). */
final class AdminSettingsController
{
    public function __construct(private readonly WinterSettings $winter)
    {
    }

    #[Route('/api/admin/settings/winter', name: 'api_admin_settings_winter', methods: ['GET'])]
    public function show(): JsonResponse
    {
        return new JsonResponse($this->view());
    }

    /** PUT {enabled: bool, starts_on: "2026-12-20"|null, ends_on: "2027-01-14"|null} → настройки и active «сейчас». */
    #[Route('/api/admin/settings/winter', name: 'api_admin_settings_winter_update', methods: ['PUT'])]
    public function update(Request $request, #[CurrentUser] UserInterface $user): JsonResponse
    {
        if ('json' !== $request->getContentTypeFormat()) {
            return new JsonResponse(['success' => false, 'error' => 'unsupported_media_type'], 415);
        }
        try {
            $data = json_decode($request->getContent(), true, 4, \JSON_THROW_ON_ERROR);
        } catch (\JsonException) {
            $data = null;
        }
        if (!\is_array($data)) {
            return new JsonResponse(['success' => false, 'error' => 'invalid_json'], 400);
        }
        [$value, $errors] = WinterSettings::parse($data);
        if ($errors) {
            return new JsonResponse(['success' => false, 'error' => 'validation_failed', 'fields' => $errors], 422);
        }
        $this->winter->save($value, $user->getUserIdentifier());

        return new JsonResponse($this->view());
    }

    /** @return array<string, mixed> */
    private function view(): array
    {
        $settings = $this->winter->load();

        return $settings + ['active' => WinterSettings::isActive($settings, new \DateTimeImmutable())];
    }
}
