<?php

declare(strict_types=1);

namespace App\Tests\Functional;

use App\Notification\LeadNotifier;
use Doctrine\DBAL\Connection;
use Symfony\Bundle\FrameworkBundle\Console\Application;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\Console\Tester\CommandTester;
use Symfony\Component\Mime\Email;

/**
 * Уведомление о новой заявке: очередь notification_outbox + письмо без персональных данных.
 * MAILER_DSN=null://null, получатели — phpunit.dist.xml.
 */
final class NotificationTest extends WebTestCase
{
    private KernelBrowser $client;

    protected function setUp(): void
    {
        $this->client = self::createClient();
        $this->db()->executeStatement('TRUNCATE lead, consent_log, lead_note, notification_outbox RESTART IDENTITY');
        self::getContainer()->get('cache.rate_limiter')->clear();
    }

    public function testNewLeadSendsEmailWithoutPersonalData(): void
    {
        $this->postLead('1b4e28ba-2fa1-41d2-883f-0016d3cca427');
        self::assertResponseStatusCodeSame(201);

        self::assertEmailCount(1);
        $email = self::getMailerMessage();
        self::assertInstanceOf(Email::class, $email);
        self::assertMatchesRegularExpression('/^Новая заявка на сайте julierez\.ru — \d\d\.\d\d, \d\d:\d\d$/u', (string) $email->getSubject());
        self::assertSame(['julia@example.test', 'kirill@example.test'], array_map(fn ($a) => $a->getAddress(), $email->getTo()));
        self::assertSame('robot@example.test', $email->getFrom()[0]->getAddress());
        self::assertMatchesRegularExpression("/^Новая заявка на сайте julierez\\.ru\nПолучена \\d\\d\\.\\d\\d\\.\\d{4} в \\d\\d:\\d\\d по Москве\\.\n\nОткрыть административную панель: https:\\/\\/admin\\.julierez\\.ru\\/\n$/u", (string) $email->getTextBody());
        self::assertStringContainsString('<a href="https://admin.julierez.ru/">Открыть административную панель</a>', $email->getHtmlBody());
        foreach (['Анна Крылова', '@anna_secret', 'Сообщение-секрет', 'Подруга-секрет', '/leads/1', '№'] as $secret) {
            self::assertStringNotContainsString($secret, $email->getTextBody().$email->getHtmlBody().$email->getSubject(), 'в уведомлении нет данных заявки');
        }

        $row = $this->db()->fetchAssociative('SELECT lead_id, sent_at, attempts, last_error FROM notification_outbox');
        self::assertSame(1, $row['lead_id']);
        self::assertNotNull($row['sent_at']);
        self::assertSame([1, null], [$row['attempts'], $row['last_error']]);
    }

    public function testReplayDoesNotNotifyTwice(): void
    {
        $this->postLead('1b4e28ba-2fa1-41d2-883f-0016d3cca427');
        $this->postLead('1b4e28ba-2fa1-41d2-883f-0016d3cca427');
        self::assertResponseStatusCodeSame(201);
        self::assertEmailCount(0, message: 'повтор того же ключа — та же заявка, письма нет');
        self::assertSame(1, (int) $this->db()->fetchOne('SELECT count(*) FROM notification_outbox'));
    }

    public function testRejectedLeadDoesNotNotify(): void
    {
        $this->client->request('POST', '/api/leads', server: ['CONTENT_TYPE' => 'application/json'], content: '{"name":"Анна","contact":"@anna"}');
        self::assertResponseStatusCodeSame(422);
        self::assertEmailCount(0);
        self::assertSame(0, (int) $this->db()->fetchOne('SELECT count(*) FROM notification_outbox'));
    }

    public function testCommandSendsPendingAsOneEmailAndSkipsExhausted(): void
    {
        foreach ([1, 2, 3] as $id) {
            $this->db()->insert('lead', ['created_at' => '2026-12-18 09:0'.($id - 1).':00+00', 'status' => 'new', 'name' => 'Заявка '.$id, 'contact' => '@c'.$id, 'page' => '/', 'request_hash' => 'x']);
        }
        $this->db()->insert('notification_outbox', ['lead_id' => 1, 'created_at' => '2026-12-18 09:00:00+00']);
        $this->db()->insert('notification_outbox', ['lead_id' => 2, 'created_at' => '2026-12-18 09:01:00+00', 'attempts' => 3, 'last_error' => 'timeout']);
        $this->db()->insert('notification_outbox', ['lead_id' => 3, 'created_at' => '2026-12-18 09:02:00+00', 'attempts' => LeadNotifier::MAX_ATTEMPTS]);

        $tester = new CommandTester((new Application(self::$kernel))->find('app:notify:send'));
        self::assertSame(0, $tester->execute([]));
        self::assertStringContainsString('заявок в нём: 2', $tester->getDisplay());
        self::assertEmailCount(1, message: 'несколько заявок — одно письмо');
        $email = self::getMailerMessage();
        self::assertInstanceOf(Email::class, $email);
        self::assertSame('Новые заявки на сайте julierez.ru (2) — 18.12, 12:01', $email->getSubject(), 'время последней заявки по Москве');
        self::assertSame("Новых заявок на сайте julierez.ru: 2\nПоследняя получена 18.12.2026 в 12:01 по Москве.\n\nОткрыть административную панель: https://admin.julierez.ru/\n", $email->getTextBody());

        $rows = $this->db()->fetchAllKeyValue('SELECT lead_id, sent_at IS NOT NULL FROM notification_outbox ORDER BY lead_id');
        self::assertSame([1 => true, 2 => true, 3 => false], $rows, 'исчерпавшие попытки не шлются');
        self::assertNull($this->db()->fetchOne('SELECT last_error FROM notification_outbox WHERE lead_id = 2'));

        $tester->execute([]);
        self::assertSame('', $tester->getDisplay(), 'повторный запуск — нечего слать');
    }

    public function testDeletedLeadDropsItsNotification(): void
    {
        $this->postLead('2b4e28ba-2fa1-41d2-883f-0016d3cca427');
        $this->db()->executeStatement('DELETE FROM lead');
        self::assertSame(0, (int) $this->db()->fetchOne('SELECT count(*) FROM notification_outbox'));
    }

    private function postLead(string $key): void
    {
        $this->client->request('POST', '/api/leads', server: [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_IDEMPOTENCY_KEY' => $key,
        ], content: json_encode([
            'name' => 'Анна Крылова', 'contact' => '@anna_secret', 'message' => 'Сообщение-секрет', 'heard_from' => 'Подруга-секрет',
            'consent' => 'yes', 'page' => '/',
        ], \JSON_THROW_ON_ERROR));
    }

    private function db(): Connection
    {
        return self::getContainer()->get('doctrine.dbal.default_connection');
    }
}
