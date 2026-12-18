<?php

declare(strict_types=1);

namespace App\Tests\Functional;

use App\Entity\AdminUser;
use App\Site\WinterSettings;
use Doctrine\DBAL\Connection;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;

/** Winter Edition: переключатель и даты в админке, публичный /api/site/winter. */
final class WinterSettingsTest extends WebTestCase
{
    private const ORIGIN = 'http://localhost:4200';

    private KernelBrowser $client;

    protected function setUp(): void
    {
        $this->client = self::createClient();
        $this->db()->executeStatement('TRUNCATE site_setting, admin_user RESTART IDENTITY');
        self::getContainer()->get('cache.rate_limiter')->clear();
        $hasher = self::getContainer()->get(UserPasswordHasherInterface::class);
        $this->db()->insert('admin_user', [
            'login' => 'julia',
            'password' => $hasher->hashPassword(new AdminUser('julia'), 'correct horse battery staple'),
            'created_at' => '2026-12-17 10:00:00+00',
        ]);
    }

    public function testPublicStateIsOffByDefaultAndCached(): void
    {
        $this->client->request('GET', '/api/site/winter');
        self::assertResponseIsSuccessful();
        self::assertSame(['active' => false], $this->json());
        $cache = (string) $this->client->getResponse()->headers->get('Cache-Control');
        self::assertStringContainsString('public', $cache);
        self::assertStringContainsString('max-age=300', $cache);
        self::assertSame([], $this->client->getResponse()->headers->getCookies());
    }

    public function testAdminTurnsWinterOnWithDates(): void
    {
        $this->send('PUT', '/api/admin/settings/winter', ['enabled' => true]);
        self::assertResponseStatusCodeSame(401);

        $this->send('POST', '/api/admin/login', ['login' => 'julia', 'password' => 'correct horse battery staple']);
        $this->send('PUT', '/api/admin/settings/winter', ['enabled' => true, 'starts_on' => null, 'ends_on' => '']);
        self::assertResponseIsSuccessful();
        $data = $this->json();
        self::assertTrue($data['enabled']);
        self::assertTrue($data['active']);
        self::assertSame('julia', $data['updated_by']);

        $this->client->request('GET', '/api/site/winter');
        self::assertSame(['active' => true], $this->json());

        $this->send('PUT', '/api/admin/settings/winter', ['enabled' => true, 'starts_on' => '2099-12-01', 'ends_on' => '2099-12-31']);
        self::assertFalse($this->json()['active']);
        $this->client->request('GET', '/api/site/winter');
        self::assertSame(['active' => false], $this->json());

        $this->send('PUT', '/api/admin/settings/winter', ['enabled' => true, 'starts_on' => '2027-01-10', 'ends_on' => '2027-01-09']);
        self::assertResponseStatusCodeSame(422);
        self::assertSame(['ends_on' => 'before_start'], $this->json()['fields']);

        $this->send('PUT', '/api/admin/settings/winter', ['enabled' => 'yes', 'starts_on' => '2027-02-30']);
        self::assertSame(['enabled' => 'required', 'starts_on' => 'invalid'], $this->json()['fields']);

        $this->send('PUT', '/api/admin/settings/winter', ['enabled' => true], 'https://evil.example');
        self::assertResponseStatusCodeSame(403);
    }

    public function testDatesAreMoscowAndInclusive(): void
    {
        $value = ['enabled' => true, 'starts_on' => '2026-12-20', 'ends_on' => '2027-01-14'];
        $utc = new \DateTimeZone('UTC');
        self::assertFalse(WinterSettings::isActive($value, new \DateTimeImmutable('2026-12-19 20:59', $utc)));
        self::assertTrue(WinterSettings::isActive($value, new \DateTimeImmutable('2026-12-19 21:00', $utc)));   // 00:00 МСК 20.12
        self::assertTrue(WinterSettings::isActive($value, new \DateTimeImmutable('2027-01-14 20:59', $utc)));
        self::assertFalse(WinterSettings::isActive($value, new \DateTimeImmutable('2027-01-14 21:00', $utc)));
        self::assertFalse(WinterSettings::isActive(['enabled' => false] + $value, new \DateTimeImmutable('2026-12-25', $utc)));
    }

    private function send(string $method, string $uri, array $data, string $origin = self::ORIGIN): void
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
}
