<?php

declare(strict_types=1);

namespace App\Notification;

use Doctrine\DBAL\ArrayParameterType;
use Doctrine\DBAL\Connection;
use Psr\Log\LoggerInterface;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\Mailer\Exception\TransportExceptionInterface;
use Symfony\Component\Mailer\MailerInterface;
use Symfony\Component\Mime\Address;
use Symfony\Component\Mime\Email;

/**
 * Уведомление о новых заявках (SEO_SPEC §8, PRIVACY_POLICY): только «Новая заявка на сайте» и ссылка на вход в админку.
 * Без номера заявки, имени, контакта и текста — персональных данных в письме нет.
 *
 * Несколько неотправленных заявок — одно письмо. Ошибка отправки не трогает заявку: строка остаётся в очереди,
 * её повторит `app:notify:send` по cron, не больше MAX_ATTEMPTS раз.
 */
final class LeadNotifier
{
    public const MAX_ATTEMPTS = 20;
    public const SUBJECT = 'Новая заявка на сайте julierez.ru';

    /** @param list<string> $emailTo */
    public function __construct(
        private readonly Connection $db,
        private readonly MailerInterface $mailer,
        private readonly LoggerInterface $logger,
        #[Autowire('%env(csv:NOTIFY_EMAIL_TO)%')] private readonly array $emailTo,
        #[Autowire('%env(NOTIFY_EMAIL_FROM)%')] private readonly string $emailFrom,
        #[Autowire('%env(ADMIN_URL)%')] private readonly string $adminUrl,
    ) {
    }

    /** @return int сколько заявок вошло в отправленное уведомление; 0 — нечего слать, не настроено или ошибка */
    public function flush(): int
    {
        $to = array_values(array_filter(array_map(static fn (?string $a) => trim((string) $a), $this->emailTo)));
        if (!$to || '' === trim($this->emailFrom)) {
            return 0;
        }

        return $this->db->transactional(function (Connection $db) use ($to): int {
            // SKIP LOCKED: параллельный запуск (cron и только что принятая заявка) не отправит то же письмо дважды
            $ids = $db->fetchFirstColumn(
                'SELECT id FROM notification_outbox WHERE sent_at IS NULL AND attempts < ? ORDER BY id LIMIT 100 FOR UPDATE SKIP LOCKED',
                [self::MAX_ATTEMPTS],
            );
            if (!$ids) {
                return 0;
            }
            $types = ['ids' => ArrayParameterType::INTEGER];
            try {
                $this->mailer->send($this->email($to));
            } catch (TransportExceptionInterface $e) {
                $error = mb_substr($e::class.': '.$e->getMessage(), 0, 255);
                $db->executeStatement('UPDATE notification_outbox SET attempts = attempts + 1, last_error = :error WHERE id IN (:ids)', ['error' => $error, 'ids' => $ids], $types);
                $this->logger->warning('Уведомление о заявке не отправлено: {error}', ['error' => $error]);

                return 0;
            }
            $db->executeStatement('UPDATE notification_outbox SET sent_at = now(), attempts = attempts + 1, last_error = NULL WHERE id IN (:ids)', ['ids' => $ids], $types);

            return \count($ids);
        });
    }

    /** @param list<string> $to */
    private function email(array $to): Email
    {
        $url = htmlspecialchars($this->adminUrl, \ENT_QUOTES);

        return (new Email())
            ->from(new Address(trim($this->emailFrom), 'julierez.ru'))
            ->to(...$to)
            ->subject(self::SUBJECT)
            ->text(self::SUBJECT."\n\nОткрыть административную панель: {$this->adminUrl}\n")
            ->html('<p>'.self::SUBJECT.'</p><p><a href="'.$url.'">Открыть административную панель</a></p>');
    }
}
