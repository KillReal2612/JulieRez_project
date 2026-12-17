<?php

declare(strict_types=1);

namespace App\Admin\Controller;

use App\Admin\LeadAdminQuery;
use App\Entity\Lead;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Routing\Requirement\Requirement;

/**
 * Раздел «Заявки». Доступ — ROLE_ADMIN (access_control), контракт — api/README.md, «Админка».
 */
final class AdminLeadController
{
    private const NOTE_MAX = 5000;
    private const SEARCH_MAX = 100;

    public function __construct(private readonly LeadAdminQuery $leads)
    {
    }

    /** GET ?status=new,in_progress&q=текст&page=1 */
    #[Route('/api/admin/leads', name: 'api_admin_leads', methods: ['GET'])]
    public function list(Request $request): JsonResponse
    {
        $statuses = array_values(array_intersect(
            Lead::STATUSES,
            explode(',', $request->query->getString('status')),
        ));
        $search = mb_substr(trim($request->query->getString('q')), 0, self::SEARCH_MAX);
        $page = max(1, min(10_000, $request->query->getInt('page', 1)));

        return new JsonResponse($this->leads->list($statuses, $search, $page));
    }

    #[Route('/api/admin/leads/{id}', name: 'api_admin_lead', requirements: ['id' => Requirement::POSITIVE_INT], methods: ['GET'])]
    public function show(int $id): JsonResponse
    {
        $lead = $this->leads->find($id);

        return null === $lead ? $this->error(404, 'not_found') : new JsonResponse($lead);
    }

    /** PATCH {"status"?: "new|in_progress|closed", "note"?: string|null} → карточка заявки. */
    #[Route('/api/admin/leads/{id}', name: 'api_admin_lead_update', requirements: ['id' => Requirement::POSITIVE_INT], methods: ['PATCH'])]
    public function update(int $id, Request $request): JsonResponse
    {
        if ('json' !== $request->getContentTypeFormat()) {
            return $this->error(415, 'unsupported_media_type');
        }
        try {
            $data = json_decode($request->getContent(), true, 4, \JSON_THROW_ON_ERROR);
        } catch (\JsonException) {
            return $this->error(400, 'invalid_json');
        }
        if (!\is_array($data)) {
            return $this->error(400, 'invalid_json');
        }

        $changes = [];
        $fields = [];
        if (\array_key_exists('status', $data)) {
            \in_array($data['status'], Lead::STATUSES, true) ? $changes['status'] = $data['status'] : $fields['status'] = 'invalid';
        }
        if (\array_key_exists('note', $data)) {
            $note = $data['note'];
            if (null !== $note && !\is_string($note)) {
                $fields['note'] = 'invalid';
            } else {
                $note = null === $note ? '' : trim(str_replace("\r\n", "\n", $note));
                mb_strlen($note) > self::NOTE_MAX ? $fields['note'] = 'too_long' : $changes['note'] = '' === $note ? null : $note;
            }
        }
        if ($fields) {
            return new JsonResponse(['success' => false, 'error' => 'validation_failed', 'fields' => $fields], 422);
        }

        if (!$this->leads->update($id, $changes)) {
            return $this->error(404, 'not_found');
        }

        return new JsonResponse($this->leads->find($id));
    }

    private function error(int $status, string $error): JsonResponse
    {
        return new JsonResponse(['success' => false, 'error' => $error], $status);
    }
}
