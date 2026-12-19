<?php

declare(strict_types=1);

namespace App\Admin\Controller;

use App\Link\ShortLinkInput;
use App\Link\ShortLinkMarkers;
use App\Link\ShortLinkQuery;
use App\Link\SitePages;
use Psr\Log\LoggerInterface;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Routing\Requirement\Requirement;
use Symfony\Component\Security\Core\User\UserInterface;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

/**
 * Раздел «UTM и ссылки»: генератор коротких ссылок julierez.ru/{slug}. Доступ — ROLE_ADMIN (access_control).
 * Удаления нет: опубликованную ссылку выключают, тогда она ведёт на главную без меток.
 */
final class AdminLinkController
{
    private const SEARCH_MAX = 100;

    public function __construct(
        private readonly ShortLinkQuery $links,
        private readonly ShortLinkMarkers $markers,
        private readonly SitePages $pages,
        private readonly LoggerInterface $logger,
    ) {
    }

    /** GET ?q=текст&source=telegram&status=active|inactive */
    #[Route('/api/admin/links', name: 'api_admin_links', methods: ['GET'])]
    public function list(Request $request): JsonResponse
    {
        $source = mb_substr(trim($request->query->getString('source')), 0, 100);
        $status = $request->query->getString('status');

        return new JsonResponse($this->links->list([
            'search' => mb_substr(trim($request->query->getString('q')), 0, self::SEARCH_MAX),
            'source' => '' === $source ? null : $source,
            'active' => match ($status) {
                'active' => true,
                'inactive' => false,
                default => null,
            },
        ]));
    }

    #[Route('/api/admin/links/{id}', name: 'api_admin_link', requirements: ['id' => Requirement::POSITIVE_INT], methods: ['GET'])]
    public function show(int $id): JsonResponse
    {
        $link = $this->links->find($id);

        return null === $link ? $this->error(404, 'not_found') : new JsonResponse($link);
    }

    /** POST {name, target, utm_source, utm_medium, utm_campaign, utm_content?, utm_term?, slug?} → 201. Пустой slug — сгенерировать. */
    #[Route('/api/admin/links', name: 'api_admin_link_create', methods: ['POST'])]
    public function create(Request $request, #[CurrentUser] UserInterface $user): JsonResponse
    {
        $data = $this->json($request);
        if ($data instanceof JsonResponse) {
            return $data;
        }
        [$fields, $errors] = ShortLinkInput::parse(array_intersect_key($data, array_flip(ShortLinkInput::FIELDS)), create: true);
        if (!isset($errors['slug']) && isset($fields['slug']) && $this->pages->has($fields['slug'])) {
            $errors['slug'] = 'reserved';
        }
        if (!isset($errors['slug']) && isset($fields['slug']) && $this->links->slugTaken($fields['slug'])) {
            $errors['slug'] = 'taken';
        }
        if ($errors) {
            return $this->invalid($errors);
        }
        $id = $this->links->create($fields, $user->getUserIdentifier());
        if (null === $id) {
            return $this->invalid(['slug' => 'taken']);   // заняли между проверкой и записью
        }
        try {
            $this->markers->sync();   // без маркера nginx не пустит адрес в API — ссылка отдавала бы 404
        } catch (\Throwable $e) {
            $this->logger->error('Маркеры коротких ссылок: {error}', ['error' => $e->getMessage()]);
        }

        return new JsonResponse($this->links->find($id), 201);
    }

    /**
     * PATCH — назначение, название, метки, active. Короткий идентификатор не меняется:
     * ссылка уже могла уйти в соцсети, для нового адреса есть «Дублировать».
     */
    #[Route('/api/admin/links/{id}', name: 'api_admin_link_update', requirements: ['id' => Requirement::POSITIVE_INT], methods: ['PATCH'])]
    public function update(int $id, Request $request): JsonResponse
    {
        $data = $this->json($request);
        if ($data instanceof JsonResponse) {
            return $data;
        }
        $data = array_intersect_key($data, array_flip(ShortLinkInput::FIELDS));
        if (!$data) {
            return $this->invalid(['fields' => 'required']);
        }
        $current = $this->links->currentSlug($id);
        if (null === $current) {
            return $this->error(404, 'not_found');
        }
        [$fields, $errors] = ShortLinkInput::parse($data, create: false);
        if (isset($fields['slug']) && !isset($errors['slug'])) {
            if ($fields['slug'] !== $current) {
                $errors['slug'] = 'readonly';
            }
            unset($fields['slug']);
        }
        if ($errors) {
            return $this->invalid($errors);
        }
        if ($fields) {
            $this->links->update($id, $fields);
        }

        return new JsonResponse($this->links->find($id));
    }

    /** @return array<string, mixed>|JsonResponse */
    private function json(Request $request): array|JsonResponse
    {
        if ('json' !== $request->getContentTypeFormat()) {
            return $this->error(415, 'unsupported_media_type');
        }
        try {
            $data = json_decode($request->getContent(), true, 4, \JSON_THROW_ON_ERROR);
        } catch (\JsonException) {
            return $this->error(400, 'invalid_json');
        }

        return \is_array($data) && ([] === $data || !array_is_list($data)) ? $data : $this->error(400, 'invalid_json');
    }

    /** @param array<string, string> $fields */
    private function invalid(array $fields): JsonResponse
    {
        return new JsonResponse(['success' => false, 'error' => 'validation_failed', 'fields' => $fields], 422);
    }

    private function error(int $status, string $error): JsonResponse
    {
        return new JsonResponse(['success' => false, 'error' => $error], $status);
    }
}
