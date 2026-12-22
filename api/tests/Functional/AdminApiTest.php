<?php

declare(strict_types=1);

namespace App\Tests\Functional;

use App\Entity\AdminUser;
use Doctrine\DBAL\Connection;
use Symfony\Bundle\FrameworkBundle\Console\Application;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\Console\Tester\CommandTester;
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
        $this->db()->executeStatement('TRUNCATE lead, consent_log, lead_note, lead_deletion, notification_outbox, admin_user RESTART IDENTITY');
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

        $cookies = [];
        foreach ($this->client->getResponse()->headers->getCookies() as $cookie) {
            $cookies[$cookie->getName()] = $cookie;
        }
        ksort($cookies);
        self::assertSame(['jr_admin', 'jr_admin_remember'], array_keys($cookies));
        foreach ($cookies as $cookie) {
            self::assertSame('/api/admin', $cookie->getPath());
            self::assertTrue($cookie->isHttpOnly());
            self::assertSame('strict', $cookie->getSameSite());
        }
        self::assertSame(0, $cookies['jr_admin']->getExpiresTime());
        self::assertEqualsWithDelta(time() + 30 * 86400, $cookies['jr_admin_remember']->getExpiresTime(), 60);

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

    public function testRememberMeRestoresLoginAfterSessionEnds(): void
    {
        $this->login();
        $this->client->getCookieJar()->expire('jr_admin', '/api/admin');   // закрыли браузер или сессия истекла

        $this->client->request('GET', '/api/admin/me');
        self::assertResponseIsSuccessful();
        self::assertSame(['login' => self::LOGIN], $this->json());
        self::assertNotNull($this->client->getCookieJar()->get('jr_admin', '/api/admin'));
    }

    public function testLogoutForgetsDevice(): void
    {
        $this->login();
        $this->client->request('POST', '/api/admin/logout', server: ['HTTP_ORIGIN' => self::ORIGIN]);
        self::assertResponseStatusCodeSame(204);
        self::assertNull($this->client->getCookieJar()->get('jr_admin_remember', '/api/admin'));

        $this->client->getCookieJar()->expire('jr_admin', '/api/admin');
        $this->client->request('GET', '/api/admin/me');
        self::assertResponseStatusCodeSame(401);
    }

    public function testPasswordChangeInvalidatesRememberedDevices(): void
    {
        $this->login();
        $this->client->getCookieJar()->expire('jr_admin', '/api/admin');
        /** @var UserPasswordHasherInterface $hasher */
        $hasher = self::getContainer()->get(UserPasswordHasherInterface::class);
        $this->db()->update('admin_user', ['password' => $hasher->hashPassword(new AdminUser(self::LOGIN), 'another long password')], ['login' => self::LOGIN]);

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
        $this->seedLead('Анна', '@anna', 'Нужен аудит', 'new', '2026-12-15 09:00:00+00', 'vk', 'audit');
        $this->seedLead('Борис', 'boris@example.com', null, 'in_progress', '2026-12-16 09:00:00+00', 'direct');
        $this->seedLead('Вера', '@vera', "Стратегия\nна год", 'closed', '2026-12-17 09:00:00+00');
        $this->login();

        $this->client->request('GET', '/api/admin/leads');
        $all = $this->json();
        self::assertSame(3, $all['total']);
        self::assertSame(['Вера', 'Борис', 'Анна'], array_column($all['items'], 'name'), 'сначала новые');
        self::assertSame(['new' => 1, 'in_progress' => 1, 'closed' => 1], $all['counts']);
        self::assertEqualsCanonicalizing(['vk' => 1, 'direct' => 1, 'none' => 1], $all['sources']);
        self::assertSame('2026-12-17T09:00:00Z', $all['items'][0]['created_at']);
        self::assertNull($all['items'][0]['journey_summary']);

        $this->client->request('GET', '/api/admin/leads?status=new,in_progress,bogus');
        self::assertSame(['Борис', 'Анна'], array_column($this->json()['items'], 'name'));

        $this->client->request('GET', '/api/admin/leads?source=vk');
        self::assertSame(['Анна'], array_column($this->json()['items'], 'name'));
        $this->client->request('GET', '/api/admin/leads?source=none');
        self::assertSame(['Вера'], array_column($this->json()['items'], 'name'), 'без аналитики');

        $this->client->request('GET', '/api/admin/leads?q='.rawurlencode('АУДИТ'));
        self::assertSame(['Анна'], array_column($this->json()['items'], 'name'), 'по сообщению и названию услуги');
        $this->client->request('GET', '/api/admin/leads?q='.rawurlencode('№ 2'));
        self::assertSame(['Борис'], array_column($this->json()['items'], 'name'), 'по номеру');
        $this->client->request('GET', '/api/admin/leads?q='.rawurlencode('%'));
        self::assertSame(0, $this->json()['total'], '% ищется буквально');
    }

    public function testCsvExportUsesFilterAndEscapesFormulas(): void
    {
        $this->seedLead('=HYPERLINK("x")', '@anna', "Строка 1\n\"Строка 2\"", 'new', '2026-12-15 09:00:00+00', 'vk', 'audit');
        $this->seedLead('Борис', '@boris', null, 'closed', '2026-12-16 21:30:00+00');
        $this->login();

        $this->client->request('GET', '/api/admin/leads/export?status=new');
        self::assertResponseIsSuccessful();
        $response = $this->client->getResponse();
        self::assertStringStartsWith('text/csv', $response->headers->get('Content-Type'));
        self::assertStringContainsString('attachment; filename="leads-', $response->headers->get('Content-Disposition'));
        $csv = $response->getContent();
        self::assertStringStartsWith("\u{FEFF}\"№\";\"Дата (МСК)\"", $csv);
        self::assertStringContainsString("\"1\";\"15.12.2026 12:00\";\"'=HYPERLINK(\"\"x\"\")\";\"'@anna\";\"Аудит проекта\";\"\";\"ВКонтакте\";\"Новая\";\"Строка 1\n\"\"Строка 2\"\"\";\"\"", $csv);
        self::assertStringNotContainsString('Борис', $csv, 'фильтр списка действует и на выгрузку');

        $this->client->request('GET', '/api/admin/leads/export');
        self::assertStringContainsString('"17.12.2026 00:30";"Борис";"\'@boris";"";"";"Нет данных";"Закрыта"', $this->client->getResponse()->getContent(), 'московское время');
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
        self::assertSame([], $lead['notes']);
        self::assertNull($lead['journey']);
        self::assertSame('avito', $lead['source_group']);

        $this->client->request('GET', '/api/admin/leads/999');
        self::assertResponseStatusCodeSame(404);
    }

    public function testUpdateStatusAndAddNotes(): void
    {
        $this->seedLead('Анна', '@anna', null, 'new', '2026-12-15 09:00:00+00');
        $this->login();

        $this->patch(1, ['status' => 'in_progress']);
        self::assertResponseIsSuccessful();
        self::assertSame('in_progress', $this->json()['status']);
        self::assertNotNull($this->json()['updated_at']);

        $this->note(1, "  Созвон в пятницу\r\n ");
        self::assertResponseStatusCodeSame(201);
        self::assertSame('Созвон в пятницу', $this->json()['body']);
        $this->note(1, 'Отправила КП');

        $this->client->request('GET', '/api/admin/leads/1');
        self::assertSame(['Созвон в пятницу', 'Отправила КП'], array_column($this->json()['notes'], 'body'), 'по порядку добавления');

        $this->client->request('GET', '/api/admin/leads?q='.rawurlencode('кп'));
        self::assertSame(['Анна'], array_column($this->json()['items'], 'name'), 'поиск по заметкам');

        $this->note(1, '   ');
        self::assertResponseStatusCodeSame(422);
        self::assertSame(['body' => 'required'], $this->json()['fields']);
        $this->note(1, str_repeat('я', 5001));
        self::assertSame(['body' => 'too_long'], $this->json()['fields']);
        $this->note(999, 'Нет такой');
        self::assertResponseStatusCodeSame(404);

        $this->patch(1, ['status' => 'deleted']);
        self::assertResponseStatusCodeSame(422);
        self::assertSame(['status' => 'invalid'], $this->json()['fields']);

        $this->patch(999, ['status' => 'closed']);
        self::assertResponseStatusCodeSame(404);

        $this->patch(1, ['status' => 'closed'], 'https://evil.example');
        self::assertResponseStatusCodeSame(403);
        self::assertSame('in_progress', $this->db()->fetchOne('SELECT status FROM lead WHERE id = 1'));
    }

    public function testCreateManualLead(): void
    {
        $this->login();

        $this->post('/api/admin/leads', ['name' => '  ', 'contact' => 'ab', 'service_id' => 'seo', 'source_group' => 'tv', 'status' => 'lost', 'created_at' => '2019-12-31T23:59']);
        self::assertResponseStatusCodeSame(422);
        self::assertSame(['name' => 'required', 'contact' => 'too_short', 'status' => 'invalid', 'service_id' => 'invalid', 'source_group' => 'invalid', 'created_at' => 'invalid'], $this->json()['fields']);
        $this->post('/api/admin/leads', ['name' => 'Ксения', 'contact' => '+7 999 123-45-67', 'created_at' => (new \DateTimeImmutable('+1 day'))->format('Y-m-d\TH:i')]);
        self::assertSame(['created_at' => 'invalid'], $this->json()['fields'], 'не в будущем');

        $this->post('/api/admin/leads', [
            'name' => " Ксения\tМорозова ", 'contact' => '+7 999 123-45-67', 'message' => "Звонок\r\nпо рекомендации",
            'service_id' => 'consult', 'source_group' => 'referral', 'status' => 'in_progress', 'created_at' => '2026-12-17T13:42',
            'heard_from' => ' От Анны ',
        ]);
        self::assertResponseStatusCodeSame(201);
        $lead = $this->json();
        self::assertSame(['Ксения Морозова', '+7 999 123-45-67', "Звонок\nпо рекомендации", 'referral', 'in_progress', '2026-12-17T10:42:00Z'], [$lead['name'], $lead['contact'], $lead['message'], $lead['source_group'], $lead['status'], $lead['created_at']], 'время московское');
        self::assertSame(['manual', 'consult'], [$lead['form']['form_type'], $lead['form']['service_id']]);
        self::assertSame('От Анны', $lead['heard_from']);
        self::assertNull($lead['consent']);
        self::assertNull($lead['journey']);

        $this->post('/api/admin/leads', ['name' => 'Без даты', 'contact' => '@nodate']);
        self::assertResponseStatusCodeSame(201);
        self::assertSame('new', $this->json()['status']);
        self::assertEqualsWithDelta(time(), strtotime($this->json()['created_at']), 5);

        $this->client->request('GET', '/api/admin/leads?source=referral');
        self::assertSame(['Ксения Морозова'], array_column($this->json()['items'], 'name'));
        self::assertFalse($this->json()['items'][0]['analytics']);

        $this->post('/api/admin/leads', ['name' => 'Чужой', 'contact' => '@evil'], 'https://evil.example');
        self::assertResponseStatusCodeSame(403);
        self::assertSame(2, (int) $this->db()->fetchOne('SELECT count(*) FROM lead'));
    }

    public function testEditLeadFields(): void
    {
        $this->seedLead('Анна', '@anna', 'Нужен аудит', 'new', '2026-12-15 09:00:00+00', 'vk', 'audit');
        $this->login();

        $this->patch(1, ['name' => 'Анна Крылова', 'contact' => 'anna@example.com', 'message' => '', 'service_id' => null, 'source_group' => 'avito', 'unknown' => 'x']);
        self::assertResponseIsSuccessful();
        $lead = $this->json();
        self::assertSame(['Анна Крылова', 'anna@example.com', null, null, 'avito', 'new'], [$lead['name'], $lead['contact'], $lead['message'], $lead['form']['service_id'], $lead['source_group'], $lead['status']]);
        self::assertNotNull($lead['updated_at']);

        self::assertNull($lead['heard_from']);
        $this->patch(1, ['heard_from' => 'Реклама в ВК']);
        self::assertSame('Реклама в ВК', $this->json()['heard_from']);
        $this->patch(1, ['heard_from' => str_repeat('я', 201)]);
        self::assertSame(['heard_from' => 'too_long'], $this->json()['fields']);
        $this->patch(1, ['heard_from' => '  ']);
        self::assertNull($this->json()['heard_from']);

        $this->patch(1, ['created_at' => '2026-12-14T10:00']);
        self::assertResponseStatusCodeSame(422);
        self::assertSame(['created_at' => 'readonly'], $this->json()['fields'], 'дату заявки с сайта не меняем');
        $this->patch(1, ['name' => str_repeat('я', 81), 'message' => ['x']]);
        self::assertSame(['name' => 'too_long', 'message' => 'invalid'], $this->json()['fields']);
        $this->patch(1, ['unknown' => 'x']);
        self::assertSame(['fields' => 'required'], $this->json()['fields']);
        self::assertSame('Анна Крылова', $this->db()->fetchOne('SELECT name FROM lead WHERE id = 1'));

        $this->post('/api/admin/leads', ['name' => 'Ксения', 'contact' => '@ksenia']);
        $this->patch(2, ['created_at' => '2026-12-14T10:00']);
        self::assertResponseIsSuccessful();
        self::assertSame('2026-12-14T07:00:00Z', $this->json()['created_at'], 'у заведённой вручную — можно');
    }

    public function testSourcesFromLinksAndDetailedFilter(): void
    {
        $this->seedLead('Блогерская', '@b1', null, 'new', '2026-12-15 09:00:00+00', 'influencer:danya_volk');
        $this->seedLead('Без имени блогера', '@b2', null, 'new', '2026-12-15 10:00:00+00', 'influencer');
        $this->seedLead('Из чата', '@c1', null, 'new', '2026-12-15 11:00:00+00', 'job_chats:mari_vacancies');
        $this->db()->insert('short_link', [
            'slug' => 'katya-post-1912', 'name' => 'Главная · katya_ivanova', 'target' => '/', 'utm_source' => 'katya_ivanova',
            'utm_medium' => 'influencer_free', 'utm_campaign' => 'portfolio', 'created_at' => '2026-12-19 10:00:00+00', 'updated_at' => '2026-12-19 10:00:00+00',
        ]);
        $this->login();

        $this->client->request('GET', '/api/admin/leads/sources');
        self::assertResponseIsSuccessful();
        $sources = $this->json()['sources'];
        foreach (['influencer', 'influencer:danya_volk', 'influencer:katya_ivanova', 'job_chats:mari_vacancies'] as $key) {
            self::assertContains($key, $sources, 'новая ссылка — сразу в списке');
        }

        $this->client->request('GET', '/api/admin/leads?source=influencer');
        self::assertSame(['Без имени блогера', 'Блогерская'], array_column($this->json()['items'], 'name'), 'группа — все блогеры');
        $this->client->request('GET', '/api/admin/leads?source=influencer:danya_volk');
        self::assertSame(['Блогерская'], array_column($this->json()['items'], 'name'));
        self::assertSame(1, $this->json()['sources']['influencer:danya_volk']);

        $this->patch(3, ['source_group' => 'influencer:katya_ivanova']);
        self::assertSame('influencer:katya_ivanova', $this->json()['source_group']);
        $this->patch(3, ['source_group' => 'vk:durov']);
        self::assertSame(['source_group' => 'invalid'], $this->json()['fields']);
    }

    public function testSingleTaskNote(): void
    {
        $this->login();
        $this->post('/api/admin/leads', ['name' => 'Ольга', 'contact' => '@olga', 'service_id' => 'single', 'service_note' => '  Оформить  шапку профиля ']);
        self::assertResponseStatusCodeSame(201);
        self::assertSame(['single', 'Оформить шапку профиля'], [$this->json()['form']['service_id'], $this->json()['form']['service_note']]);

        $this->client->request('GET', '/api/admin/leads', ['q' => 'шапку']);
        self::assertSame(['Оформить шапку профиля'], array_column($this->json()['items'], 'service_note'), 'поиск и список');

        $this->patch(1, ['service_note' => str_repeat('я', 201)]);
        self::assertSame(['service_note' => 'too_long'], $this->json()['fields']);
        $this->patch(1, ['service_id' => 'audit', 'service_note' => 'останется?']);
        self::assertSame(['audit', null], [$this->json()['form']['service_id'], $this->json()['form']['service_note']], 'у другой услуги задачи нет');
    }

    public function testDeleteLeadForeverWithJournal(): void
    {
        $this->seedLead('Анна', '@anna', 'Удалите мои данные', 'new', '2026-12-15 09:00:00+00', 'vk');
        $this->seedLead('Борис', '@boris', null, 'new', '2026-12-16 09:00:00+00');
        $this->db()->insert('consent_log', ['lead_id' => 1, 'created_at' => '2026-12-15 09:00:00+00', 'ip' => '203.0.113.7', 'user_agent' => 'UA', 'page_url' => 'https://julierez.ru/', 'consent_version' => '2026-12-18']);
        $this->delete(1, ['reason' => 'withdrawn']);
        self::assertResponseStatusCodeSame(401);

        $this->login();
        $this->post('/api/admin/leads/1/notes', ['body' => 'Просила удалить']);
        $this->delete(1, []);
        self::assertResponseStatusCodeSame(422);
        self::assertSame(['reason' => 'required'], $this->json()['fields']);
        $this->delete(1, ['reason' => 'because']);
        self::assertSame(['reason' => 'invalid'], $this->json()['fields']);
        $this->delete(1, ['reason' => 'withdrawn'], 'https://evil.example');
        self::assertResponseStatusCodeSame(403);
        self::assertSame(1, (int) $this->db()->fetchOne('SELECT count(*) FROM lead WHERE id = 1'));

        $this->delete(1, ['reason' => 'withdrawn']);
        self::assertResponseStatusCodeSame(204);
        $count = fn (string $table) => (int) $this->db()->fetchOne("SELECT count(*) FROM {$table} WHERE lead_id = 1");
        self::assertSame([0, 0], [$count('consent_log'), $count('lead_note')], 'согласие и заметки удалены вместе с заявкой');
        self::assertSame(['Борис'], $this->db()->fetchFirstColumn('SELECT name FROM lead'));
        $journal = $this->db()->fetchAssociative("SELECT lead_id, to_char(lead_created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI') AS created, deleted_by, reason FROM lead_deletion");
        self::assertSame(['lead_id' => 1, 'created' => '2026-12-15 09:00', 'deleted_by' => self::LOGIN, 'reason' => 'withdrawn'], $journal, 'в журнале нет ПДн клиента');

        $this->client->request('GET', '/api/admin/leads/1');
        self::assertResponseStatusCodeSame(404);
        $this->delete(1, ['reason' => 'withdrawn']);
        self::assertResponseStatusCodeSame(404);
        self::assertSame(1, (int) $this->db()->fetchOne('SELECT count(*) FROM lead_deletion'));
    }

    public function testDemoCommandReplacesOnlyDemoLeads(): void
    {
        $this->seedLead('Настоящая', '@real', null, 'new', '2026-12-15 09:00:00+00');
        $tester = new CommandTester((new Application(self::$kernel))->find('app:leads:demo'));

        self::assertSame(0, $tester->execute([]));
        self::assertSame(0, $tester->execute([]));
        self::assertSame(9, (int) $this->db()->fetchOne('SELECT count(*) FROM lead'), 'повторный запуск заменяет демо, а не добавляет');
        self::assertSame(1, (int) $this->db()->fetchOne('SELECT count(*) FROM lead WHERE journey IS NULL AND source IS NULL AND form_type IS DISTINCT FROM \'manual\' AND request_hash = \'demo\''), 'пример без аналитики');
        self::assertGreaterThan(5, (int) $this->db()->fetchOne('SELECT count(*) FROM lead WHERE journey IS NOT NULL'));

        $this->login();
        $this->client->request('GET', '/api/admin/leads?q='.rawurlencode('Анна Крылова'));
        self::assertSame(['duration' => 384, 'cases' => 2, 'works' => 4, 'slides_seen' => 19, 'slides_total' => 25, 'videos' => 1, 'videos_full' => 1], $this->json()['items'][0]['journey_summary']);

        self::assertSame(0, $tester->execute(['--remove' => true]));
        self::assertSame(['Настоящая'], $this->db()->fetchFirstColumn('SELECT name FROM lead'));
    }

    public function testCardShowsJourneyWithSummary(): void
    {
        $this->client->request('POST', '/api/leads', server: ['CONTENT_TYPE' => 'application/json'], content: json_encode([
            'name' => 'Юлия', 'contact' => '@julierez', 'consent' => 'yes', 'page' => '/services', 'source' => 'direct',
            'journey' => [
                ['ago' => 384, 'type' => 'page', 'path' => '/', 'title' => 'Главная', 'kind' => 'page'],
                ['ago' => 350, 'type' => 'page', 'path' => '/cases/acecase-b2c', 'kind' => 'case'],
                ['ago' => 300, 'type' => 'work', 'path' => '/practice/design', 'id' => 'stories_acecase', 'title' => 'AceCase', 'kind' => 'stories', 'slides' => '11001'],
                ['ago' => 200, 'type' => 'video', 'path' => '/practice/reels', 'id' => '123_456', 'title' => 'MCROSS', 'percent' => 100],
                ['ago' => 100, 'type' => 'video', 'path' => '/practice/reels', 'id' => '123_457', 'percent' => 78],
                ['ago' => 60, 'type' => 'cta', 'path' => '/services', 'title' => 'Обсудить формат', 'kind' => 'formats', 'id' => 'audit'],
            ],
        ], \JSON_THROW_ON_ERROR));
        self::assertResponseStatusCodeSame(201);
        $this->login();

        $this->client->request('GET', '/api/admin/leads/1');
        $lead = $this->json();
        self::assertSame('direct', $lead['source_group']);
        self::assertCount(6, $lead['journey']);
        self::assertSame(['page', 'page', 'work', 'video', 'video', 'cta'], array_column($lead['journey'], 'type'));
        self::assertSame('11001', $lead['journey'][2]['slides']);
        self::assertSame(['duration' => 384, 'cases' => 1, 'works' => 1, 'slides_seen' => 3, 'slides_total' => 5, 'videos' => 2, 'videos_full' => 2], $lead['journey_summary']);

        $this->client->request('GET', '/api/admin/leads');
        self::assertSame($lead['journey_summary'], $this->json()['items'][0]['journey_summary']);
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

    private function delete(int $id, array $data, string $origin = self::ORIGIN): void
    {
        $this->client->request('DELETE', '/api/admin/leads/'.$id, server: ['CONTENT_TYPE' => 'application/json', 'HTTP_ORIGIN' => $origin], content: json_encode($data, \JSON_THROW_ON_ERROR));
    }

    private function patch(int $id, array $data, string $origin = self::ORIGIN): void
    {
        $this->client->request('PATCH', '/api/admin/leads/'.$id, server: ['CONTENT_TYPE' => 'application/json', 'HTTP_ORIGIN' => $origin], content: json_encode($data, \JSON_THROW_ON_ERROR));
    }

    private function post(string $uri, array $data, string $origin = self::ORIGIN): void
    {
        $this->client->request('POST', $uri, server: ['CONTENT_TYPE' => 'application/json', 'HTTP_ORIGIN' => $origin], content: json_encode($data, \JSON_THROW_ON_ERROR));
    }

    private function seedLead(string $name, string $contact, ?string $message, string $status, string $createdAt, ?string $source = null, ?string $service = null): void
    {
        $this->db()->insert('lead', [
            'created_at' => $createdAt, 'status' => $status, 'name' => $name, 'contact' => $contact,
            'message' => $message, 'page' => '/', 'request_hash' => hash('sha256', $name),
            'source_group' => $source, 'service_id' => $service,
        ]);
    }

    private function note(int $id, string $body): void
    {
        $this->client->request('POST', '/api/admin/leads/'.$id.'/notes', server: ['CONTENT_TYPE' => 'application/json', 'HTTP_ORIGIN' => self::ORIGIN], content: json_encode(['body' => $body], \JSON_THROW_ON_ERROR));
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
