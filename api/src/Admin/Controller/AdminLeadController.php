<?php

declare(strict_types=1);

namespace App\Admin\Controller;

use App\Admin\Labels;
use App\Admin\LeadAdminQuery;
use App\Admin\LeadInput;
use App\Entity\Lead;
use App\Lead\SourceGroup;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Routing\Requirement\Requirement;
use Symfony\Component\Security\Core\User\UserInterface;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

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

    /** GET ?status=new,in_progress&source=vk&q=текст&page=1 */
    #[Route('/api/admin/leads', name: 'api_admin_leads', methods: ['GET'])]
    public function list(Request $request): JsonResponse
    {
        $page = max(1, min(10_000, $request->query->getInt('page', 1)));

        return new JsonResponse($this->leads->list($this->filter($request), $page));
    }

    /** Та же выборка, что в списке, — CSV для Excel (UTF-8 с BOM, «;»), время московское. */
    #[Route('/api/admin/leads/export', name: 'api_admin_leads_export', methods: ['GET'])]
    public function export(Request $request): Response
    {
        $moscow = new \DateTimeZone(Labels::TIMEZONE);
        $lines = [['№', 'Дата (МСК)', 'Клиент', 'Контакт', 'Услуга', 'Что за задача', 'Источник', 'Статус', 'Сообщение', 'Откуда узнали']];
        foreach ($this->leads->export($this->filter($request)) as $row) {
            $lines[] = [
                $row['id'],
                (new \DateTimeImmutable($row['created_at']))->setTimezone($moscow)->format('d.m.Y H:i'),
                $row['name'],
                $row['contact'],
                Labels::SERVICES[$row['service_id'] ?? ''] ?? '',
                $row['service_note'] ?? '',
                SourceGroup::label($row['source_group']),
                Labels::STATUSES[$row['status']] ?? $row['status'],
                $row['message'] ?? '',
                $row['heard_from'] ?? '',
            ];
        }
        $csv = "\u{FEFF}".implode("\r\n", array_map($this->csvLine(...), $lines))."\r\n";

        return new Response($csv, 200, [
            'Content-Type' => 'text/csv; charset=utf-8',
            'Content-Disposition' => 'attachment; filename="leads-'.(new \DateTimeImmutable('now', $moscow))->format('Y-m-d').'.csv"',
            'Cache-Control' => 'no-store',
        ]);
    }

    /** GET → {"sources": ["telegram", "influencer:danya_volk", …]} — источники для фильтра и формы заявки. */
    #[Route('/api/admin/leads/sources', name: 'api_admin_lead_sources', methods: ['GET'])]
    public function sources(): JsonResponse
    {
        return new JsonResponse(['sources' => $this->leads->sourceOptions()]);
    }

    #[Route('/api/admin/leads/{id}', name: 'api_admin_lead', requirements: ['id' => Requirement::POSITIVE_INT], methods: ['GET'])]
    public function show(int $id): JsonResponse
    {
        $lead = $this->leads->find($id);

        return null === $lead ? $this->error(404, 'not_found') : new JsonResponse($lead);
    }

    /** POST {name, contact, message?, heard_from?, service_id?, service_note?, source_group?, status?, created_at?} → 201 карточка. Заявка «вручную». */
    #[Route('/api/admin/leads', name: 'api_admin_lead_create', methods: ['POST'])]
    public function create(Request $request): JsonResponse
    {
        $data = $this->json($request);
        if ($data instanceof JsonResponse) {
            return $data;
        }
        [$fields, $errors] = LeadInput::parse($data, create: true);
        if ($errors) {
            return $this->invalid($errors);
        }

        return new JsonResponse($this->leads->find($this->leads->create($fields)), 201);
    }

    /**
     * PATCH — любые поля из LeadInput::FIELDS → карточка заявки.
     * Дату обращения можно поправить только у заявки, заведённой вручную: у заявки с сайта её поставил сервер.
     */
    #[Route('/api/admin/leads/{id}', name: 'api_admin_lead_update', requirements: ['id' => Requirement::POSITIVE_INT], methods: ['PATCH'])]
    public function update(int $id, Request $request): JsonResponse
    {
        $data = $this->json($request);
        if ($data instanceof JsonResponse) {
            return $data;
        }
        $data = array_intersect_key($data, array_flip(LeadInput::FIELDS));
        if (!$data) {
            return $this->invalid(['fields' => 'required']);
        }
        [$fields, $errors] = LeadInput::parse($data, create: false);
        $formType = $this->leads->formType($id);
        if (false === $formType) {
            return $this->error(404, 'not_found');
        }
        if (isset($fields['created_at']) && LeadAdminQuery::FORM_MANUAL !== $formType) {
            $errors['created_at'] = 'readonly';
        }
        if ($errors) {
            return $this->invalid($errors);
        }
        $this->leads->update($id, $fields);

        return new JsonResponse($this->leads->find($id));
    }

    /**
     * DELETE {"reason": "withdrawn"|"expired"|"spam"} → 204. Безвозвратно: заявка, согласие, заметки;
     * в журнал lead_deletion — номер, даты, кто удалил и причина (без ПДн).
     */
    #[Route('/api/admin/leads/{id}', name: 'api_admin_lead_delete', requirements: ['id' => Requirement::POSITIVE_INT], methods: ['DELETE'])]
    public function delete(int $id, Request $request, #[CurrentUser] UserInterface $user): Response
    {
        $data = $this->json($request);
        if ($data instanceof JsonResponse) {
            return $data;
        }
        $reason = $data['reason'] ?? null;
        if (!\is_string($reason) || !isset(Labels::DELETE_REASONS[$reason])) {
            return $this->invalid(['reason' => null === $reason ? 'required' : 'invalid']);
        }

        return $this->leads->delete($id, $user->getUserIdentifier(), $reason) ? new Response(null, 204) : $this->error(404, 'not_found');
    }

    /** POST {"body": "…"} → 201 {id, created_at, body}. Заметки только добавляются. */
    #[Route('/api/admin/leads/{id}/notes', name: 'api_admin_lead_note', requirements: ['id' => Requirement::POSITIVE_INT], methods: ['POST'])]
    public function addNote(int $id, Request $request): JsonResponse
    {
        $data = $this->json($request);
        if ($data instanceof JsonResponse) {
            return $data;
        }
        $body = \is_string($data['body'] ?? null) ? trim(str_replace(["\r\n", "\r"], "\n", $data['body'])) : null;
        if (null === $body || '' === $body) {
            return $this->invalid(['body' => 'required']);
        }
        if (mb_strlen($body) > self::NOTE_MAX) {
            return $this->invalid(['body' => 'too_long']);
        }
        $note = $this->leads->addNote($id, $body);

        return null === $note ? $this->error(404, 'not_found') : new JsonResponse($note, 201);
    }

    /** @return array{statuses: list<string>, source: ?string, search: string} */
    private function filter(Request $request): array
    {
        $source = $request->query->getString('source');

        return [
            'statuses' => array_values(array_intersect(Lead::STATUSES, explode(',', $request->query->getString('status')))),
            'source' => SourceGroup::isValid($source) || LeadAdminQuery::SOURCE_NONE === $source ? $source : null,
            'search' => mb_substr(trim($request->query->getString('q')), 0, self::SEARCH_MAX),
        ];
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

        return \is_array($data) ? $data : $this->error(400, 'invalid_json');
    }

    /** Ячейки в кавычках; формулы (=, +, -, @) экранируются, чтобы Excel их не выполнил. */
    private function csvLine(array $cells): string
    {
        return implode(';', array_map(static function (mixed $cell): string {
            $cell = (string) $cell;
            if (preg_match('/^[=+\-@\t\r]/', $cell)) {
                $cell = "'".$cell;
            }

            return '"'.str_replace('"', '""', $cell).'"';
        }, $cells));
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
