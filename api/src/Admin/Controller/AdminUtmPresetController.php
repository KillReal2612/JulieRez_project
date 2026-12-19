<?php

declare(strict_types=1);

namespace App\Admin\Controller;

use App\Link\UtmPresetQuery;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Routing\Requirement\Requirement;

/**
 * Свои кнопки «UTM и ссылки»: Юля добавляет источник, канал, кампанию, формат контента или ключевое слово.
 * Доступ — ROLE_ADMIN (access_control).
 */
final class AdminUtmPresetController
{
    public function __construct(private readonly UtmPresetQuery $presets)
    {
    }

    #[Route('/api/admin/link-presets', name: 'api_admin_link_presets', methods: ['GET'])]
    public function list(): JsonResponse
    {
        return new JsonResponse(['items' => $this->presets->list()]);
    }

    /** POST {kind, label, value, medium?, source_group?, slug?, scope?, dated?} → 201 кнопка; 422 с fields; 409 exists. */
    #[Route('/api/admin/link-presets', name: 'api_admin_link_preset_create', methods: ['POST'])]
    public function create(Request $request): JsonResponse
    {
        if ('json' !== $request->getContentTypeFormat()) {
            return $this->error(415, 'unsupported_media_type');
        }
        try {
            $data = json_decode($request->getContent(), true, 4, \JSON_THROW_ON_ERROR);
        } catch (\JsonException) {
            return $this->error(400, 'invalid_json');
        }
        if (!\is_array($data) || array_is_list($data)) {
            return $this->error(400, 'invalid_json');
        }
        [$fields, $errors] = UtmPresetQuery::parse($data);
        if ($errors) {
            return new JsonResponse(['success' => false, 'error' => 'validation_failed', 'fields' => $errors], 422);
        }
        $preset = $this->presets->create($fields);

        return match ($preset) {
            'exists' => $this->error(409, 'exists'),
            'limit' => $this->error(422, 'limit'),
            default => new JsonResponse($preset, 201),
        };
    }

    #[Route('/api/admin/link-presets/{id}', name: 'api_admin_link_preset_delete', requirements: ['id' => Requirement::POSITIVE_INT], methods: ['DELETE'])]
    public function delete(int $id): Response
    {
        return $this->presets->delete($id) ? new Response(null, 204) : $this->error(404, 'not_found');
    }

    private function error(int $status, string $error): JsonResponse
    {
        return new JsonResponse(['success' => false, 'error' => $error], $status);
    }
}
