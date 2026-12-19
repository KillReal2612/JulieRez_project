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
 * Уведомление о новых заявках (SEO_SPEC §8, PRIVACY_POLICY): «Новая заявка на сайте», время получения по Москве
 * и ссылка на вход в админку. Без номера заявки, имени, контакта и текста — персональных данных в письме нет.
 * Время в теме и тексте делает письма разными: одинаковые письма подряд антиспам Яндекса отклоняет (554 5.7.1).
 *
 * Несколько неотправленных заявок — одно письмо. Ошибка отправки не трогает заявку: строка остаётся в очереди,
 * её повторит `app:notify:send` по cron, не больше MAX_ATTEMPTS раз.
 */
final class LeadNotifier
{
    public const MAX_ATTEMPTS = 20;
    public const SUBJECT = 'Новая заявка на сайте julierez.ru';
    private const TIMEZONE = 'Europe/Moscow';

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
            $rows = $db->fetchAllKeyValue(
                'SELECT o.id, l.created_at FROM notification_outbox o JOIN lead l ON l.id = o.lead_id
                 WHERE o.sent_at IS NULL AND o.attempts < ? ORDER BY o.id LIMIT 100 FOR UPDATE OF o SKIP LOCKED',
                [self::MAX_ATTEMPTS],
            );
            if (!$rows) {
                return 0;
            }
            $ids = array_keys($rows);
            $latest = max(array_map(static fn (string $at) => new \DateTimeImmutable($at), $rows));
            $types = ['ids' => ArrayParameterType::INTEGER];
            try {
                $this->mailer->send($this->email($to, \count($ids), $latest));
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
    private function email(array $to, int $count, \DateTimeImmutable $latest): Email
    {
        $local = $latest->setTimezone(new \DateTimeZone(self::TIMEZONE));
        $when = $local->format('d.m.Y').' в '.$local->format('H:i').' по Москве';
        [$subject, $lines] = 1 === $count
            ? [self::SUBJECT.' — '.$local->format('d.m, H:i'), [self::SUBJECT, 'Получена '.$when.'.']]
            : ["Новые заявки на сайте julierez.ru ({$count}) — ".$local->format('d.m, H:i'), ["Новых заявок на сайте julierez.ru: {$count}", 'Последняя получена '.$when.'.']];
        $url = htmlspecialchars($this->adminUrl, \ENT_QUOTES);

        return (new Email())
            ->from(new Address(trim($this->emailFrom), 'julierez.ru'))
            ->to(...$to)
            ->subject($subject)
            ->text(implode("\n", $lines)."\n\nОткрыть административную панель: {$this->adminUrl}\n")
            ->html('<p>'.implode('<br>', array_map(static fn (string $l) => htmlspecialchars($l, \ENT_QUOTES), $lines)).'</p><p><a href="'.$url.'">Открыть административную панель</a></p>');
    }
}
