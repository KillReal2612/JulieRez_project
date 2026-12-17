<?php

declare(strict_types=1);

namespace App\Tests\Functional;

use App\Entity\AdminUser;
use Doctrine\DBAL\Connection;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;

/**
 * Админка: вход, сессия, раздел «Заявки». Настоящий PostgreSQL (julierez_test).
 */
final class AdminApiTest extends WebTestCase
{
    private const LOGIN = 'julia';
    private const PASSWORD = 'correct horse battery staple';
    private const ORIGIN = 'http://localhost:4200';

    private KernelBrowser $client;

    protected function setUp(): void
    {
        $this->client = self::createClient();
        $this->db()->executeStatement('TRUNCATE lead, consent_log, admin_user RESTART IDENTITY');
        self::getContainer()->get('cache.rate_limiter')->clear();

        $user = new AdminUser(self::LOGIN);
        /** @var UserPasswordHasherInterface $hasher */
        $hasher = self::getContainer()->get(UserPasswordHasherInterface::class);
        $this->db()->insert('admin_user', [
            'login' => self::LOGIN,
            'password' => $hasher->hashPassword($user, self::PASSWORD),
            'created_at' => '2026-12-17 10:00:00+00',
        ]);
    }

    public function testEverythingRequiresLogin(): void
    {
        foreach ([['GET', '/api/admin/me'], ['GET', '/api/admin/leads'], ['GET', '/api/admin/leads/1'], ['PATCH', '/api/admin/leads/1']] as [$method, $uri]) {
            $this->client->request($method, $uri, server: ['CONTENT_TYPE' => 'application/json', 'HTTP_ORIGIN' => self::ORIGIN], content: '{}');
            self::assertResponseStatusCodeSame(401, "$method $uri");
            self::assertSame(['success' => false, 'error' => 'unauthorized'], $this->json());
        }
    }

    public function testWrongPasswordAndUnknownLoginLookTheSame(): void
    {
        $this->login(self::LOGIN, 'wrong password, long enough');
        self::assertResponseStatusCodeSame(401);
        self::assertSame(['success' => false, 'error' => 'invalid_credentials'], $this->json());

        $this->login('nobody', self::PASSWORD);
        self::assertResponseStatusCodeSame(401);
        self::assertSame(['success' => false, 'error' => 'invalid_credentials'], $this->json());
    }

    public function testLoginSetsStrictSessionCookieAndMeWorks(): void
    {
        $this->login();
        self::assertResponseIsSuccessful();
        self::assertSame(['login' => self::LOGIN], $this->json());

        $cookie = $this->client->getResponse()->headers->getCookies()[0];
        self::assertSame('jr_admin', $cookie->getName());
        self::assertSame('/api/admin', $cookie->getPath());
        self::assertTrue($cookie->isHttpOnly());
        self::assertSame('strict', $cookie->getSameSite());

        $this->client->request('GET', '/api/admin/me');
        self::assertResponseIsSuccessful();
        self::assertSame(['login' => self::LOGIN], $this->json());
    }

    public function testFiveFailuresLockLoginEvenWithRightPassword(): void
    {
        $this->client->disableReboot();
        for ($i = 0; $i < 5; ++$i) {
            $this->login(self::LOGIN, 'wrong password number '.$i);
            self::assertResponseStatusCodeSame(401);
        }

        $this->login();
        self::assertResponseStatusCodeSame(429);
        self::assertSame('too_many_attempts', $this->json()['error']);
        self::assertResponseHasHeader('Retry-After');
    }

    public function testLogoutEndsSession(): void
    {
        $this->login();
        $this->client->request('POST', '/api/admin/logout', server: ['HTTP_ORIGIN' => self::ORIGIN]);
        self::assertResponseStatusCodeSame(204);

        $this->client->request('GET', '/api/admin/me');
        self::assertResponseStatusCodeSame(401);
    }

    public function testForeignOriginCannotLoginOrChange(): void
    {
        $this->login(origin: 'https://evil.example');
        self::assertResponseStatusCodeSame(403);
        self::assertSame('forbidden_origin', $this->json()['error']);
    }

    public function testListFiltersSearchesAndCounts(): void
    {
        $this->seedLead('Анна', '@anna', 'Нужен аудит', 'new', '2026-12-15 09:00:00+00');
        $this->seedLead('Борис', 'boris@example.com', null, 'in_progress', '2026-12-16 09:00:00+00');
        $this->seedLead('Вера', '@vera', "Стратегия\nна год", 'closed', '2026-12-17 09:00:00+00');
        $this->login();

        $this->client->request('GET', '/api/admin/leads');
        $all = $this->json();
        self::assertSame(3, $all['total']);
        self::assertSame(['Вера', 'Борис', 'Анна'], array_column($all['items'], 'name'), 'сначала новые');
        self::assertSame(['new' => 1, 'in_progress' => 1, 'closed' => 1], $all['counts']);
        self::assertSame('Стратегия на год', $all['items'][0]['message_preview']);
        self::assertSame('2026-12-17T09:00:00Z', $all['items'][0]['created_at']);

        $this->client->request('GET', '/api/admin/leads?status=new,in_progress,bogus');
        self::assertSame(['Борис', 'Анна'], array_column($this->json()['items'], 'name'));

        $this->client->request('GET', '/api/admin/leads?q='.rawurlencode('АУДИТ'));
        self::assertSame(['Анна'], array_column($this->json()['items'], 'name'));

        $this->client->request('GET', '/api/admin/leads?q='.rawurlencode('%'));
        self::assertSame(0, $this->json()['total'], '% ищется буквально');
    }

    public function testCardShowsContextAttributionAndConsent(): void
    {
        $this->client->request('POST', '/api/leads', server: ['CONTENT_TYPE' => 'application/json', 'REMOTE_ADDR' => '203.0.113.9', 'HTTP_USER_AGENT' => 'PHPUnit'], content: json_encode([
            'name' => 'Юлия', 'contact' => '@julierez', 'message' => 'Привет', 'consent' => 'yes', 'page' => '/services',
            'form_id' => 'contact_modal', 'service_id' => 'audit', 'source' => 'avito', 'utm' => ['utm_source' => 'avito'],
        ], \JSON_THROW_ON_ERROR));
        self::assertResponseStatusCodeSame(201);

        $this->login();
        $this->client->request('GET', '/api/admin/leads/1');
        self::assertResponseIsSuccessful();
        $lead = $this->json();
        self::assertSame('Юлия', $lead['name']);
        self::assertSame('new', $lead['status']);
        self::assertSame('audit', $lead['form']['service_id']);
        self::assertSame('avito', $lead['attribution']['utm_source']);
        self::assertSame('203.0.113.9', $lead['consent']['ip']);
        self::assertSame('https://julierez.ru/services', $lead['consent']['page_url']);
        self::assertNull($lead['updated_at']);

        $this->client->request('GET', '/api/admin/leads/999');
        self::assertResponseStatusCodeSame(404);
    }

    public function testUpdateStatusAndNote(): void
    {
        $this->seedLead('Анна', '@anna', null, 'new', '2026-12-15 09:00:00+00');
        $this->login();

        $this->patch(1, ['status' => 'in_progress', 'note' => "  Созвон в пятницу\r\n "]);
        self::assertResponseIsSuccessful();
        $lead = $this->json();
        self::assertSame('in_progress', $lead['status']);
        self::assertSame('Созвон в пятницу', $lead['note']);
        self::assertNotNull($lead['updated_at']);

        $this->patch(1, ['note' => '']);
        self::assertNull($this->json()['note'], 'пустая заметка — null');
        self::assertSame('in_progress', $this->json()['status'], 'статус не трогали');

        $this->patch(1, ['status' => 'deleted', 'note' => str_repeat('я', 5001)]);
        self::assertResponseStatusCodeSame(422);
        self::assertSame(['status' => 'invalid', 'note' => 'too_long'], $this->json()['fields']);

        $this->patch(999, ['status' => 'closed']);
        self::assertResponseStatusCodeSame(404);

        $this->patch(1, ['status' => 'closed'], 'https://evil.example');
        self::assertResponseStatusCodeSame(403);
        self::assertSame('in_progress', $this->db()->fetchOne('SELECT status FROM lead WHERE id = 1'));
    }

    public function testPublicLeadEndpointStaysWithoutSession(): void
    {
        $this->client->request('POST', '/api/leads', server: ['CONTENT_TYPE' => 'application/json'], content: '{"name":"А","contact":"@abc","consent":"yes","page":"/"}');
        self::assertResponseStatusCodeSame(201);
        self::assertSame([], $this->client->getResponse()->headers->getCookies());
    }

    private function login(string $login = self::LOGIN, string $password = self::PASSWORD, string $origin = self::ORIGIN): void
    {
        $this->client->request('POST', '/api/admin/login', server: ['CONTENT_TYPE' => 'application/json', 'HTTP_ORIGIN' => $origin], content: json_encode(['login' => $login, 'password' => $password], \JSON_THROW_ON_ERROR));
    }

    private function patch(int $id, array $data, string $origin = self::ORIGIN): void
    {
        $this->client->request('PATCH', '/api/admin/leads/'.$id, server: ['CONTENT_TYPE' => 'application/json', 'HTTP_ORIGIN' => $origin], content: json_encode($data, \JSON_THROW_ON_ERROR));
    }

    private function seedLead(string $name, string $contact, ?string $message, string $status, string $createdAt): void
    {
        $this->db()->insert('lead', [
            'created_at' => $createdAt, 'status' => $status, 'name' => $name, 'contact' => $contact,
            'message' => $message, 'page' => '/', 'request_hash' => hash('sha256', $name),
        ]);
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
