<?php

declare(strict_types=1);

namespace App\Controller;

use App\Lead\ConsentProof;
use App\Lead\LeadRejected;
use App\Lead\LeadRequestParser;
use App\Lead\LeadWriter;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\RateLimiter\RateLimiterFactoryInterface;
use Symfony\Component\Routing\Attribute\Route;

/**
 * POST /api/leads — контракт в api/README.md.
 * 201 {"success": true, "lead_id": …} только после COMMIT; иначе 4xx/5xx без lead_id.
 */
final class LeadController
{
    private const MAX_SAFE_INTEGER = 9007199254740991;

    /** @param list<string> $allowedOrigins */
    public function __construct(
        private readonly LeadRequestParser $parser,
        private readonly LeadWriter $writer,
        #[Autowire(service: 'limiter.lead_submit')]
        private readonly RateLimiterFactoryInterface $limiter,
        private readonly string $siteOrigin,
        private readonly array $allowedOrigins,
        private readonly string $consentVersion,
    ) {
    }

    #[Route('/api/leads', name: 'api_leads_create', methods: ['POST'])]
    public function create(Request $request): JsonResponse
    {
        try {
            $origin = $request->headers->get('Origin');
            if (null !== $origin && !\in_array($origin, $this->allowedOrigins, true)) {
                throw new LeadRejected(403, 'forbidden_origin');
            }

            $lead = $this->parser->parse($request);

            // Повтор после сбоя сети: лимит не тратим, отдаём исходный ID.
            if (null !== $id = $this->writer->findReplay($lead)) {
                return $this->saved($id);
            }

            $limit = $this->limiter->create($request->getClientIp() ?? 'unknown')->consume();
            if (!$limit->isAccepted()) {
                $response = $this->error(new LeadRejected(429, 'rate_limited'));
                $response->headers->set('Retry-After', (string) max(1, $limit->getRetryAfter()->getTimestamp() - time()));

                return $response;
            }

            $id = $this->writer->save($lead, new ConsentProof(
                ip: $request->getClientIp(),
                userAgent: $this->truncate($request->headers->get('User-Agent'), 512),
                pageUrl: rtrim($this->siteOrigin, '/').$lead->page,
                version: $this->consentVersion,
            ));

            return $this->saved($id);
        } catch (LeadRejected $e) {
            return $this->error($e);
        }
    }

    private function saved(string $id): JsonResponse
    {
        // Большие ID отдаём строкой, чтобы не потерять точность в JavaScript.
        $value = ctype_digit($id) && \strlen($id) <= 16 && (int) $id <= self::MAX_SAFE_INTEGER ? (int) $id : $id;

        return new JsonResponse(['success' => true, 'lead_id' => $value], 201);
    }

    private function error(LeadRejected $e): JsonResponse
    {
        return new JsonResponse(
            ['success' => false, 'error' => $e->error] + ($e->fields ? ['fields' => $e->fields] : []),
            $e->status,
        );
    }

    private function truncate(?string $value, int $max): ?string
    {
        if (null === $value || '' === $value) {
            return null;
        }

        return mb_substr(mb_scrub($value, 'UTF-8'), 0, $max);
    }
}
