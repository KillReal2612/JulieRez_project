<?php

declare(strict_types=1);

namespace App\Tests\Functional;

use App\Entity\AdminUser;
use Symfony\Bundle\FrameworkBundle\Console\Application;
use Symfony\Component\Console\Tester\CommandTester;
use Doctrine\DBAL\Connection;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;

/**
 * «UTM и ссылки»: генератор в админке, редирект /{slug} и файлы-маркеры для nginx. Настоящий PostgreSQL (julierez_test).
 */
final class ShortLinkApiTest extends WebTestCase
{
    private const LOGIN = 'julia';
    private const PASSWORD = 'correct horse battery staple';
    private const ORIGIN = 'http://localhost:4200';
    private const BROWSER = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1';

    private const TG = [
        'name' => 'Портфолио · Telegram',
        'target' => 'https://julierez.ru/',
        'utm_source' => 'telegram',
        'utm_medium' => 'social',
        'utm_campaign' => 'portfolio',
        'slug' => 'tg',
    ];

    private KernelBrowser $client;

    protected function setUp(): void
    {
        $this->client = self::createClient();
        $this->db()->executeStatement('TRUNCATE short_link, utm_preset, admin_user RESTART IDENTITY');
        self::getContainer()->get('cache.rate_limiter')->clear();
        array_map('unlink', glob(self::markersDir().'/*') ?: []);

        /** @var UserPasswordHasherInterface $hasher */
        $hasher = self::getContainer()->get(UserPasswordHasherInterface::class);
        $this->db()->insert('admin_user', [
            'login' => self::LOGIN,
            'password' => $hasher->hashPassword(new AdminUser(self::LOGIN), self::PASSWORD),
            'created_at' => '2026-12-17 10:00:00+00',
        ]);
    }

    public function testManagementRequiresLogin(): void
    {
        foreach ([['GET', '/api/admin/links'], ['POST', '/api/admin/links'], ['GET', '/api/admin/links/1'], ['PATCH', '/api/admin/links/1']] as [$method, $uri]) {
            $this->send($method, $uri, self::TG);
            self::assertResponseStatusCodeSame(401, "$method $uri");
        }
    }

    public function testCreateBuildsFullAndShortUrls(): void
    {
        $this->login();
        $this->send('POST', '/api/admin/links', self::TG);
        self::assertResponseStatusCodeSame(201);
        $link = $this->json();

        self::assertSame('tg', $link['slug']);
        self::assertSame('/', $link['target']);
        self::assertSame('https://julierez.ru/?utm_source=telegram&utm_medium=social&utm_campaign=portfolio', $link['full_url']);
        self::assertSame('https://julierez.ru/tg', $link['short_url']);
        self::assertTrue($link['active']);
        self::assertSame(0, $link['clicks']);
        self::assertNull($link['utm_content']);
        self::assertSame(self::LOGIN, $link['created_by']);
        self::assertNotNull($link['created_at']);
    }

    public function testTargetIsNormalizedAndKeepsOwnQueryAndFragment(): void
    {
        $this->login();
        $this->send('POST', '/api/admin/links', ['target' => 'julierez.ru/services.html?tab=b2b#faq', 'utm_content' => 'bio post', 'slug' => 'HH-2026'] + self::TG);
        self::assertResponseStatusCodeSame(201);
        $link = $this->json();

        self::assertSame('hh-2026', $link['slug']);
        self::assertSame('/services?tab=b2b#faq', $link['target']);
        self::assertSame('https://julierez.ru/services?tab=b2b&utm_source=telegram&utm_medium=social&utm_campaign=portfolio&utm_content=bio%20post#faq', $link['full_url']);
    }

    public function testTargetMustStayOnOwnDomain(): void
    {
        $this->login();
        $cases = [
            'https://evil.example/' => 'foreign_host',
            '//evil.example/path' => 'foreign_host',
            'https://julierez.ru.evil.example/' => 'foreign_host',
            'javascript:alert(1)' => 'invalid',
            'https://julierez.ru:8443/' => 'invalid',
            'https://user@julierez.ru/' => 'invalid',
            '/a b' => 'invalid',
            '/../admin' => 'invalid',
            '/?utm_source=vk' => 'utm_in_target',
            '' => 'required',
        ];
        foreach ($cases as $target => $error) {
            $this->send('POST', '/api/admin/links', ['target' => $target] + self::TG);
            self::assertResponseStatusCodeSame(422, $target);
            self::assertSame($error, $this->json()['fields']['target'] ?? null, $target);
        }
    }

    public function testRequiredTagsAndSlugRules(): void
    {
        $this->login();
        $this->send('POST', '/api/admin/links', ['utm_source' => ' ', 'utm_medium' => '', 'utm_campaign' => null, 'slug' => 'не-латиница', 'name' => ''] + self::TG);
        self::assertResponseStatusCodeSame(422);
        self::assertSame(['name' => 'required', 'utm_source' => 'required', 'utm_medium' => 'required', 'utm_campaign' => 'required', 'slug' => 'invalid'], $this->json()['fields']);

        $this->send('POST', '/api/admin/links', self::TG);
        self::assertResponseStatusCodeSame(201);
        $this->send('POST', '/api/admin/links', ['slug' => 'TG'] + self::TG);
        self::assertResponseStatusCodeSame(422);
        self::assertSame(['slug' => 'taken'], $this->json()['fields']);

        // Ссылки в корне сайта: адрес страницы или служебный путь занять нельзя
        // занятое собранным сайтом (SITE_DIR): страница, папка или файл в корне — ручного списка нет
        foreach (['services', 'Cases', 'about', 'og', 'robots', 'favicon'] as $slug) {
            $this->send('POST', '/api/admin/links', ['slug' => $slug] + self::TG);
            self::assertResponseStatusCodeSame(422, $slug);
            self::assertSame(['slug' => 'reserved'], $this->json()['fields'], $slug);
        }
    }

    public function testEmptySlugIsGenerated(): void
    {
        $this->login();
        $this->send('POST', '/api/admin/links', ['slug' => ''] + self::TG);
        self::assertResponseStatusCodeSame(201);
        self::assertMatchesRegularExpression('/^[a-hj-km-np-z2-9]{6}$/', $this->json()['slug']);
    }

    public function testUpdateChangesDestinationButNotSlug(): void
    {
        $this->login();
        $this->send('POST', '/api/admin/links', self::TG);

        $this->send('PATCH', '/api/admin/links/1', ['target' => '/cases', 'utm_campaign' => 'cases', 'active' => false]);
        self::assertResponseIsSuccessful();
        $link = $this->json();
        self::assertSame('/cases', $link['target']);
        self::assertFalse($link['active']);
        self::assertSame('https://julierez.ru/cases?utm_source=telegram&utm_medium=social&utm_campaign=cases', $link['full_url']);

        $this->send('PATCH', '/api/admin/links/1', ['slug' => 'telegram']);
        self::assertResponseStatusCodeSame(422);
        self::assertSame(['slug' => 'readonly'], $this->json()['fields']);

        $this->send('PATCH', '/api/admin/links/1', ['slug' => 'tg', 'name' => 'Кейсы · Telegram']);
        self::assertResponseIsSuccessful();

        $this->send('PATCH', '/api/admin/links/1', []);
        self::assertResponseStatusCodeSame(422);

        $this->send('PATCH', '/api/admin/links/99', ['name' => 'x']);
        self::assertResponseStatusCodeSame(404);
    }

    public function testListSearchAndFilters(): void
    {
        $this->login();
        $this->send('POST', '/api/admin/links', self::TG);
        $this->send('POST', '/api/admin/links', ['name' => 'Резюме · HH', 'utm_source' => 'hh', 'utm_medium' => 'jobs', 'utm_campaign' => 'resume', 'slug' => 'hh'] + self::TG);
        $this->send('PATCH', '/api/admin/links/2', ['active' => false]);

        $this->send('GET', '/api/admin/links');
        $list = $this->json();
        self::assertSame(2, $list['total']);
        self::assertSame(['hh' => 1, 'telegram' => 1], $list['sources']);
        self::assertSame(['hh', 'tg'], array_column($list['items'], 'slug'));

        $this->send('GET', '/api/admin/links?q='.rawurlencode('Резюме'));
        self::assertSame(['hh'], array_column($this->json()['items'], 'slug'));
        $this->send('GET', '/api/admin/links?source=Telegram');
        self::assertSame(['tg'], array_column($this->json()['items'], 'slug'));
        $this->send('GET', '/api/admin/links?status=inactive');
        self::assertSame(['hh'], array_column($this->json()['items'], 'slug'));
        $this->send('GET', '/api/admin/links?q=100%25');
        self::assertSame([], $this->json()['items']);
    }

    public function testChangesNeedAdminOrigin(): void
    {
        $this->login();
        $this->send('POST', '/api/admin/links', self::TG, 'https://evil.example');
        self::assertResponseStatusCodeSame(403);
    }

    public function testRedirectIs302WithTagsAndCountsPeopleOnly(): void
    {
        $this->login();
        $this->send('POST', '/api/admin/links', ['target' => '/services#faq'] + self::TG);

        $this->visit('/tg');
        self::assertResponseStatusCodeSame(302);
        $response = $this->client->getResponse();
        self::assertSame('/services?utm_source=telegram&utm_medium=social&utm_campaign=portfolio#faq', $response->headers->get('Location'));
        self::assertStringContainsString('no-store', (string) $response->headers->get('Cache-Control'));
        self::assertSame('noindex, nofollow', $response->headers->get('X-Robots-Tag'));
        self::assertNull($response->headers->getCookies()[0] ?? null);

        $this->visit('/TG');   // в API регистр не важен (nginx пускает только строчные — по маркеру)
        $this->visit('/tg', 'TelegramBot (like TwitterBot)');
        $this->visit('/tg', '');
        $this->visit('/tg', self::BROWSER, 'HEAD');
        $this->visit('/tg', 'Mozilla/5.0 (Linux; Android 14) Chrome/131.0 Mobile Safari/537.36 Telegram-Android/11.5.3');

        self::assertSame(3, (int) $this->db()->fetchOne('SELECT clicks FROM short_link WHERE id = 1'));
        self::assertNotNull($this->db()->fetchOne('SELECT last_click_at FROM short_link WHERE id = 1'));
    }

    public function testInactiveLinkGoesHomeWithoutTagsAndUnknownIs404(): void
    {
        $this->login();
        $this->send('POST', '/api/admin/links', self::TG);
        $this->send('PATCH', '/api/admin/links/1', ['active' => false]);

        $this->visit('/tg');
        self::assertResponseStatusCodeSame(302);
        self::assertSame('/', $this->client->getResponse()->headers->get('Location'));
        self::assertSame(0, (int) $this->db()->fetchOne('SELECT clicks FROM short_link WHERE id = 1'));
        self::assertFileExists(self::markersDir().'/tg', 'выключенная ссылка ведёт на главную — маркер остаётся');

        // /r/{slug} в API больше нет: прежние ссылки nginx переводит 301 на /{slug}
        foreach (['/r/tg', '/r/nope', '/nope', '/a_b', '/tg/x', '/-x'] as $uri) {
            $this->visit($uri);
            self::assertResponseStatusCodeSame(404, $uri);
        }
    }

    public function testCreateWritesMarkerForNginx(): void
    {
        $this->login();
        self::assertFileDoesNotExist(self::markersDir().'/tg');
        $this->send('POST', '/api/admin/links', self::TG);
        self::assertResponseStatusCodeSame(201);
        self::assertFileExists(self::markersDir().'/tg');
        self::assertSame('', file_get_contents(self::markersDir().'/tg'));

        $this->send('POST', '/api/admin/links', ['slug' => 'services'] + self::TG);
        self::assertResponseStatusCodeSame(422);
        self::assertFileDoesNotExist(self::markersDir().'/services', 'отклонённая ссылка маркер не получает');
    }

    public function testSyncCommandRebuildsMarkersFromDatabase(): void
    {
        $this->login();
        $this->send('POST', '/api/admin/links', self::TG);
        $this->send('PATCH', '/api/admin/links/1', ['active' => false]);
        $dir = self::markersDir();
        unlink($dir.'/tg');
        touch($dir.'/stale');          // ссылки с таким slug в базе нет
        touch($dir.'/.keep');          // чужой файл — не трогаем

        $tester = new CommandTester((new Application(self::$kernel))->find('app:links:sync'));
        self::assertSame(0, $tester->execute([]));
        self::assertStringContainsString('добавлено 1, удалено 1', $tester->getDisplay());
        self::assertFileExists($dir.'/tg');
        self::assertFileDoesNotExist($dir.'/stale');
        self::assertFileExists($dir.'/.keep');
        unlink($dir.'/.keep');

        $tester->execute([]);
        self::assertStringContainsString('добавлено 0, удалено 0', $tester->getDisplay());
    }

    public function testOwnPresets(): void
    {
        $this->send('GET', '/api/admin/link-presets');
        self::assertResponseStatusCodeSame(401);
        $this->login();

        $this->send('POST', '/api/admin/link-presets', ['kind' => 'source', 'label' => ' Катя  Иванова ', 'value' => 'Katya_Ivanova', 'medium' => 'influencer_free', 'source_group' => 'influencer', 'slug' => 'katya']);
        self::assertResponseStatusCodeSame(201);
        self::assertSame(['source', 'Катя Иванова', 'katya_ivanova', 'influencer_free', 'influencer', 'katya'], [$this->json()['kind'], $this->json()['label'], $this->json()['value'], $this->json()['medium'], $this->json()['source_group'], $this->json()['slug']]);
        $this->send('POST', '/api/admin/link-presets', ['kind' => 'source', 'label' => 'Ещё раз', 'value' => 'katya_ivanova', 'medium' => 'social', 'source_group' => 'social']);
        self::assertResponseStatusCodeSame(409);

        $this->send('POST', '/api/admin/link-presets', ['kind' => 'content', 'label' => 'Вебинар', 'value' => 'webinar', 'scope' => 'tg', 'dated' => true]);
        self::assertResponseStatusCodeSame(201);
        $this->send('POST', '/api/admin/link-presets', ['kind' => 'content', 'label' => 'Вебинар', 'value' => 'webinar']);
        self::assertResponseStatusCodeSame(201, 'тот же формат для всех площадок — отдельная кнопка');
        $this->send('POST', '/api/admin/link-presets', ['kind' => 'term', 'label' => 'Таргетолог', 'value' => 'targetolog']);
        self::assertResponseStatusCodeSame(201);

        $this->send('POST', '/api/admin/link-presets', ['kind' => 'content', 'label' => '', 'value' => 'web_inar']);
        self::assertSame(['label' => 'required', 'value' => 'invalid'], $this->json()['fields'], 'в коде формата нет «_»');
        $this->send('POST', '/api/admin/link-presets', ['kind' => 'content', 'label' => 'QR', 'value' => 'qr']);
        self::assertSame(['value' => 'invalid'], $this->json()['fields']);
        $this->send('POST', '/api/admin/link-presets', ['kind' => 'source', 'label' => 'X', 'value' => 'Мой канал', 'source_group' => 'tv']);
        self::assertSame(['value' => 'invalid', 'medium' => 'required', 'source_group' => 'invalid'], $this->json()['fields']);
        $this->send('POST', '/api/admin/link-presets', ['kind' => 'color', 'label' => 'X', 'value' => 'x']);
        self::assertSame(['kind' => 'invalid'], $this->json()['fields']);
        $this->send('POST', '/api/admin/link-presets', ['kind' => 'term', 'label' => 'X', 'value' => 'x'], 'https://evil.example');
        self::assertResponseStatusCodeSame(403);

        $this->send('GET', '/api/admin/link-presets');
        self::assertSame(['katya_ivanova', 'webinar', 'webinar', 'targetolog'], array_column($this->json()['items'], 'value'));
        $this->send('DELETE', '/api/admin/link-presets/1');
        self::assertResponseStatusCodeSame(204);
        $this->send('DELETE', '/api/admin/link-presets/1');
        self::assertResponseStatusCodeSame(404);
        self::assertSame(3, (int) $this->db()->fetchOne('SELECT count(*) FROM utm_preset'));
    }

    private function visit(string $uri, string $userAgent = self::BROWSER, string $method = 'GET'): void
    {
        $this->client->request($method, $uri, server: ['HTTP_USER_AGENT' => $userAgent]);
    }

    private function login(): void
    {
        $this->send('POST', '/api/admin/login', ['login' => self::LOGIN, 'password' => self::PASSWORD]);
        self::assertResponseIsSuccessful();
    }

    private function send(string $method, string $uri, array $data = [], string $origin = self::ORIGIN): void
    {
        $this->client->request($method, $uri, server: ['CONTENT_TYPE' => 'application/json', 'HTTP_ORIGIN' => $origin], content: json_encode($data, \JSON_THROW_ON_ERROR));
    }

    private function json(): array
    {
        return json_decode($this->client->getResponse()->getContent(), true, 512, \JSON_THROW_ON_ERROR);
    }

    private function db(): Connection
    {
        return self::getContainer()->get('doctrine.dbal.default_connection');
    }

    private static function markersDir(): string
    {
        return (string) $_SERVER['SHORTLINK_MARKERS_DIR'];
    }
}
