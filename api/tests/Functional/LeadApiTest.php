<?php

declare(strict_types=1);

namespace App\Tests\Functional;

use Doctrine\DBAL\Connection;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;

/**
 * POST /api/leads против настоящего PostgreSQL (база julierez_test).
 * Перед первым запуском: APP_ENV=test php bin/console doctrine:migrations:migrate -n
 */
final class LeadApiTest extends WebTestCase
{
    private const KEY = '1b4e28ba-2fa1-41d2-883f-0016d3cca427';

    private KernelBrowser $client;

    protected function setUp(): void
    {
        $this->client = self::createClient();
        $this->db()->executeStatement('TRUNCATE lead, consent_log, lead_note, notification_outbox RESTART IDENTITY');
        self::getContainer()->get('cache.rate_limiter')->clear();
    }

    public function testSavesLeadWithConsentAndAttribution(): void
    {
        $this->post($this->payload() + [
            'client_id' => '1702300000123456789',
            'landing_page' => '/',
            'source' => 'avito',
            'referrer' => '',
            'utm' => ['utm_source' => 'avito', 'utm_medium' => 'cpc', 'utm_foo' => 'x'],
        ], ['HTTP_USER_AGENT' => 'PHPUnit', 'REMOTE_ADDR' => '203.0.113.7']);

        self::assertResponseStatusCodeSame(201);
        self::assertSame(['success' => true, 'lead_id' => 1], $this->json());

        $lead = $this->db()->fetchAssociative('SELECT * FROM lead');
        self::assertSame('Юлия', $lead['name']);
        self::assertSame('@julierez', $lead['contact']);
        self::assertSame("Строка 1\nСтрока 2", $lead['message']);
        self::assertSame('Посоветовала подруга', $lead['heard_from']);
        self::assertSame('new', $lead['status']);
        self::assertSame('/services', $lead['page']);
        self::assertSame('contact_modal', $lead['form_id']);
        self::assertSame('modal', $lead['form_type']);
        self::assertSame('services_discuss_audit', $lead['cta_id']);
        self::assertSame('formats', $lead['cta_source']);
        self::assertSame('Обсудить формат', $lead['cta_text']);
        self::assertSame('formats', $lead['section_id']);
        self::assertSame(3, $lead['section_position']);
        self::assertSame('audit', $lead['service_id']);
        self::assertSame('/', $lead['landing_page']);
        self::assertSame('avito', $lead['source']);
        self::assertNull($lead['referrer']);
        self::assertSame('avito', $lead['utm_source']);
        self::assertSame('cpc', $lead['utm_medium']);
        self::assertNull($lead['utm_campaign']);
        self::assertSame('1702300000123456789', $lead['client_id']);
        self::assertSame(self::KEY, $lead['idempotency_key']);
        self::assertSame('avito', $lead['source_group']);

        $consent = $this->db()->fetchAssociative('SELECT * FROM consent_log');
        self::assertSame(1, $consent['lead_id']);
        self::assertSame('203.0.113.7', $consent['ip']);
        self::assertSame('PHPUnit', $consent['user_agent']);
        self::assertSame('https://julierez.ru/services', $consent['page_url']);
        self::assertSame('2026-12-18', $consent['consent_version']);
        self::assertSame($lead['created_at'], $consent['created_at']);
    }

    public function testAcceptsLeadWithoutAnalyticsConsent(): void
    {
        $data = $this->payload();
        unset($data['cta_text'], $data['service_id'], $data['section_position']);
        $this->post($data, [], null);

        self::assertResponseStatusCodeSame(201);
        $lead = $this->db()->fetchAssociative('SELECT * FROM lead');
        self::assertNull($lead['client_id']);
        self::assertNull($lead['source']);
        self::assertNull($lead['landing_page']);
        self::assertNull($lead['utm_source']);
        self::assertNull($lead['idempotency_key']);
        self::assertNull($lead['source_group'], 'без согласия источника нет');
        self::assertNull($lead['journey']);
        self::assertSame('services_discuss_audit', $lead['cta_id']);
    }

    public function testAcceptsOldClientWithOnlyFormFields(): void
    {
        $this->post(['name' => 'Аня', 'contact' => 'anna@example.com', 'consent' => 'yes', 'page' => '/'], [], null);

        self::assertResponseStatusCodeSame(201);
        self::assertSame(1, (int) $this->db()->fetchOne('SELECT count(*) FROM lead'));
    }

    public function testAcceptsFormData(): void
    {
        $this->client->request('POST', '/api/leads', [
            'name' => 'Аня', 'contact' => 't.me/anna', 'consent' => 'yes', 'page' => '/about', 'company' => '',
        ]);

        self::assertResponseStatusCodeSame(201);
        self::assertSame('/about', $this->db()->fetchOne('SELECT page FROM lead'));
    }

    public function testDropsUnknownMetadataButKeepsLead(): void
    {
        $this->post([
            'form_id' => 'evil_form',
            'cta_source' => 'banner',
            'cta_text' => '<script>',
            'cta_id' => 'DROP TABLE',
            'section_position' => 0,
            'service_id' => 'premium',
            'origin_page_path' => '/services?utm_source=x',
            'referrer' => 'https://example.com/path',
            'client_id' => 'abc',
            'utm' => ['utm_source' => str_repeat('a', 257)],
        ] + $this->payload());

        self::assertResponseStatusCodeSame(201);
        $lead = $this->db()->fetchAssociative('SELECT * FROM lead');
        foreach (['form_id', 'cta_source', 'cta_text', 'cta_id', 'section_position', 'service_id', 'origin_page_path', 'referrer', 'client_id', 'utm_source'] as $field) {
            self::assertNull($lead[$field], $field);
        }
        self::assertSame('Юлия', $lead['name']);
    }

    public function testJourneyIsStoredWithServerTimeAndBadStepsDropped(): void
    {
        $this->post($this->payload() + ['source' => 'referral', 'referrer' => 'https://m.vk.com', 'journey' => [
            ['ago' => 120, 'type' => 'page', 'path' => '/', 'title' => "  Главная\u{0007} ", 'kind' => 'page'],
            ['ago' => 60, 'type' => 'work', 'path' => '/practice/visual', 'id' => 'visual_Sneakers', 'slides' => '1012', 'percent' => 101],
            ['ago' => 30, 'type' => 'script', 'path' => '/'],
            ['ago' => -5, 'type' => 'page', 'path' => '/about'],
            ['ago' => 10, 'type' => 'page', 'path' => 'https://evil.example/'],
            'не объект',
        ]]);

        self::assertResponseStatusCodeSame(201);
        $lead = $this->db()->fetchAssociative('SELECT created_at, source_group, journey FROM lead');
        self::assertSame('vk', $lead['source_group'], 'referrer m.vk.com');
        $journey = json_decode($lead['journey'], true);
        self::assertCount(2, $journey, 'битые шаги отброшены, заявка сохранена');
        self::assertEqualsCanonicalizing(['at', 'type', 'path', 'title', 'kind'], array_keys($journey[0]));
        self::assertSame('Главная', $journey[0]['title']);
        self::assertArrayNotHasKey('slides', $journey[1], '«1012» — не кадры');
        self::assertArrayNotHasKey('percent', $journey[1]);
        self::assertSame('visual_Sneakers', $journey[1]['id']);
        $created = new \DateTimeImmutable($lead['created_at']);
        self::assertSame(120, $created->getTimestamp() - (new \DateTimeImmutable($journey[0]['at']))->getTimestamp(), 'время от сервера, не от браузера');
    }

    public function testValidationErrorsReturn422WithoutLeadId(): void
    {
        $this->post(['name' => '  ', 'contact' => 'ab', 'message' => str_repeat('я', 3001), 'heard_from' => str_repeat('я', 201), 'page' => 'services'], [], null);

        self::assertResponseStatusCodeSame(422);
        self::assertSame([
            'success' => false,
            'error' => 'validation_failed',
            'fields' => ['name' => 'required', 'contact' => 'too_short', 'message' => 'too_long', 'heard_from' => 'too_long', 'consent' => 'required', 'page' => 'invalid'],
        ], $this->json());
        self::assertSame(0, (int) $this->db()->fetchOne('SELECT count(*) FROM lead'));
    }

    public function testHoneypotRejectsWithoutSaving(): void
    {
        $this->post(['company' => 'ООО Бот'] + $this->payload());

        self::assertResponseStatusCodeSame(422);
        self::assertSame(['success' => false, 'error' => 'rejected'], $this->json());
        self::assertSame(0, (int) $this->db()->fetchOne('SELECT count(*) FROM lead'));
    }

    public function testReplayWithSameKeyReturnsOriginalId(): void
    {
        $this->post($this->payload());
        self::assertSame(1, $this->json()['lead_id']);

        // Метаданные между попытками могут измениться — это всё ещё тот же запрос.
        $this->post(['source' => 'direct', 'section_position' => 5] + $this->payload());
        self::assertResponseStatusCodeSame(201);
        self::assertSame(['success' => true, 'lead_id' => 1], $this->json());

        self::assertSame(1, (int) $this->db()->fetchOne('SELECT count(*) FROM lead'));
        self::assertSame(1, (int) $this->db()->fetchOne('SELECT count(*) FROM consent_log'));
        self::assertNull($this->db()->fetchOne('SELECT source FROM lead'), 'первый снимок не заменяется');
    }

    public function testSameKeyWithDifferentContentIsConflict(): void
    {
        $this->post($this->payload());
        $this->post(['message' => 'Другой текст'] + $this->payload());

        self::assertResponseStatusCodeSame(409);
        self::assertSame(['success' => false, 'error' => 'idempotency_conflict'], $this->json());
        self::assertSame(1, (int) $this->db()->fetchOne('SELECT count(*) FROM lead'));
    }

    public function testInvalidIdempotencyKeyIsBadRequest(): void
    {
        $this->post($this->payload(), [], 'not-a-uuid');

        self::assertResponseStatusCodeSame(400);
        self::assertSame(0, (int) $this->db()->fetchOne('SELECT count(*) FROM lead'));
    }

    public function testRateLimitPerIpDoesNotCountReplays(): void
    {
        $this->client->disableReboot();
        $server = ['REMOTE_ADDR' => '198.51.100.10'];

        for ($i = 1; $i <= 5; ++$i) {
            $this->post(['message' => 'Заявка '.$i] + $this->payload(), $server, \sprintf('00000000-0000-4000-8000-%012d', $i));
            self::assertResponseStatusCodeSame(201);
        }
        // Повтор пятой заявки после сбоя — не новая заявка.
        $this->post(['message' => 'Заявка 5'] + $this->payload(), $server, '00000000-0000-4000-8000-000000000005');
        self::assertResponseStatusCodeSame(201);
        self::assertSame(5, $this->json()['lead_id']);

        $this->post(['message' => 'Заявка 6'] + $this->payload(), $server, '00000000-0000-4000-8000-000000000006');
        self::assertResponseStatusCodeSame(429);
        self::assertResponseHasHeader('Retry-After');
        self::assertSame(['success' => false, 'error' => 'rate_limited'], $this->json());

        $this->post(['message' => 'Другой IP'] + $this->payload(), ['REMOTE_ADDR' => '198.51.100.11'], '00000000-0000-4000-8000-000000000007');
        self::assertResponseStatusCodeSame(201);
    }

    public function testForeignOriginIsForbidden(): void
    {
        $this->post($this->payload(), ['HTTP_ORIGIN' => 'https://evil.example']);

        self::assertResponseStatusCodeSame(403);
        self::assertSame(0, (int) $this->db()->fetchOne('SELECT count(*) FROM lead'));
    }

    public function testSiteOriginIsAllowed(): void
    {
        $this->post($this->payload(), ['HTTP_ORIGIN' => 'https://julierez.ru']);

        self::assertResponseStatusCodeSame(201);
    }

    public function testMalformedJsonAndMediaType(): void
    {
        $this->client->request('POST', '/api/leads', server: ['CONTENT_TYPE' => 'application/json'], content: '{"name":');
        self::assertResponseStatusCodeSame(400);
        self::assertSame(['success' => false, 'error' => 'invalid_json'], $this->json());

        $this->client->request('POST', '/api/leads', server: ['CONTENT_TYPE' => 'text/plain'], content: 'hello');
        self::assertResponseStatusCodeSame(415);
    }

    public function testWrongMethodAndUnknownRouteAreJson(): void
    {
        $this->client->request('GET', '/api/leads');
        self::assertResponseStatusCodeSame(405);
        self::assertSame(['success' => false, 'error' => 'method_not_allowed'], $this->json());

        $this->client->request('POST', '/api/unknown');
        self::assertResponseStatusCodeSame(404);
        self::assertSame(['success' => false, 'error' => 'not_found'], $this->json());
    }

    /** Ровно то, что шлёт ContactForm.astro при согласии: форма + leadContext() + formContext(). */
    private function payload(): array
    {
        return [
            'name' => '  Юлия ',
            'contact' => '@julierez',
            'message' => "Строка 1\r\nСтрока 2\u{0007}",
            'heard_from' => " Посоветовала\tподруга ",
            'consent' => 'yes',
            'company' => '',
            'page' => '/services',
            'section_id' => 'formats',
            'section_position' => 3,
            'origin_page_id' => 'services',
            'origin_page_path' => '/services',
            'form_id' => 'contact_modal',
            'form_type' => 'modal',
            'cta_source' => 'formats',
            'cta_id' => 'services_discuss_audit',
            'service_id' => 'audit',
            'cta_text' => 'Обсудить формат',
        ];
    }

    private function post(array $data, array $server = [], ?string $key = self::KEY): void
    {
        $server += ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'];
        if (null !== $key) {
            $server['HTTP_IDEMPOTENCY_KEY'] = $key;
        }
        $this->client->request('POST', '/api/leads', server: $server, content: json_encode($data, \JSON_THROW_ON_ERROR));
    }

    private function json(): array
    {
        return json_decode($this->client->getResponse()->getContent(), true, 512, \JSON_THROW_ON_ERROR);
    }

    private function db(): Connection
    {
        return self::getContainer()->get('doctrine.dbal.default_connection');
    }
}
