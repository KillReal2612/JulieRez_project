<?php

declare(strict_types=1);

namespace App\Admin\Command;

use App\Admin\Labels;
use App\Admin\LeadAdminQuery;
use Doctrine\DBAL\Connection;
use Doctrine\DBAL\Types\Types;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Input\InputOption;
use Symfony\Component\Console\Output\OutputInterface;
use Symfony\Component\Console\Style\SymfonyStyle;
use Symfony\Component\DependencyInjection\Attribute\Autowire;

/**
 * Демо-заявки для локальной админки: имена и тексты из макета, разные источники и пути до заявки.
 * На проде не запускается. Повторный запуск заменяет прошлые демо-заявки (метка request_hash = 'demo').
 *   php bin/console app:leads:demo           # создать или пересоздать
 *   php bin/console app:leads:demo --remove  # только удалить
 */
#[AsCommand(name: 'app:leads:demo', description: 'Демо-заявки для локальной админки (не для прода)')]
final class DemoLeadsCommand extends Command
{
    public const MARK = 'demo';

    private const SITE = 'https://julierez.ru';
    private const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1';
    private const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

    public function __construct(
        private readonly Connection $db,
        #[Autowire('%kernel.environment%')] private readonly string $env,
        #[Autowire('%app.consent_version%')] private readonly string $consentVersion,
    ) {
        parent::__construct();
    }

    protected function configure(): void
    {
        $this->addOption('remove', null, InputOption::VALUE_NONE, 'Удалить демо-заявки и ничего не создавать');
    }

    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        $io = new SymfonyStyle($input, $output);
        if ('prod' === $this->env) {
            $io->error('Демо-заявки только для локальной базы: APP_ENV=prod.');

            return Command::FAILURE;
        }

        $removed = $this->db->executeStatement('DELETE FROM lead WHERE request_hash = ?', [self::MARK]);
        if ($input->getOption('remove')) {
            $io->success("Удалено демо-заявок: {$removed}.");

            return Command::SUCCESS;
        }

        $ids = $this->db->transactional(fn () => array_map($this->insert(...), $this->leads()));
        $io->success(\sprintf('Демо-заявок: %d (№ %s). Прошлых удалено: %d.', \count($ids), implode(', ', $ids), $removed));

        return Command::SUCCESS;
    }

    /** @return list<array<string, mixed>> */
    private function leads(): array
    {
        $visual = static fn (int $ago, string $slug, string $title, string $slides) => [$ago, ['type' => 'work', 'path' => '/practice/visual/'.$slug, 'id' => 'visual_'.$slug, 'kind' => 'visual', 'title' => $title, 'slides' => $slides]];
        $page = static fn (int $ago, string $path, string $kind = 'page') => [$ago, ['type' => 'page', 'path' => $path, 'kind' => $kind]];
        $format = static fn (int $ago, string $service) => [
            [$ago + 6, ['type' => 'service', 'path' => '/services', 'id' => $service]],
            [$ago, ['type' => 'cta', 'path' => '/services', 'id' => $service, 'kind' => 'formats', 'title' => 'Обсудить формат']],
        ];
        $formatForm = ['form_id' => 'contact_modal', 'form_type' => 'modal', 'page' => '/services', 'cta_source' => 'formats', 'cta_text' => 'Обсудить формат', 'cta_id' => 'formats_cta', 'section_id' => 'formats'];

        return [
            [
                'at' => [1, '13:42'], 'status' => 'in_progress', 'name' => 'Анна Крылова', 'contact' => 'anna@example.com', 'service_id' => 'audit',
                'message' => 'Юлия, добрый день! У нас небольшой бренд украшений. Реклама приводит людей на сайт, но заказов мало. Хочу разобраться, где теряем покупателей. Сколько стоит аудит и когда сможете начать?',
                'source_group' => 'vk', 'source' => 'utm', 'landing_page' => '/', 'utm_source' => 'vk', 'utm_medium' => 'cpc', 'utm_campaign' => 'audit_dec', 'utm_content' => 'carousel_1',
                'ua' => self::IPHONE, 'notes' => [[95, 'Ответила на письмо. До созвона запросить ссылку на магазин и статистику продаж за ноябрь.']],
                'journey' => [
                    $page(384, '/'), $page(350, '/cases/acecase-b2c', 'case'), $page(290, '/practice/design', 'portfolio'),
                    [280, ['type' => 'work', 'path' => '/practice/design', 'id' => 'stories_acecase', 'kind' => 'stories', 'title' => 'AceCase · Доказательство качества', 'slides' => '110011101']],
                    $page(220, '/cases/personal-brand', 'case'),
                    $visual(200, 'hr-expert', 'Личный бренд HR-эксперта', '1111011'),
                    $page(150, '/practice/visual', 'portfolio'),
                    $visual(140, 'sneakers', 'Магазин кроссовок MCROSS', '11111'),
                    $visual(110, 'glinka', "Гончарная мастерская Глин'Ка", '1100'),
                    $page(100, '/practice/reels', 'portfolio'),
                    [90, ['type' => 'video', 'path' => '/practice/reels', 'id' => '-243850647_456239020', 'title' => 'Мастер-класс по лепке из глины', 'percent' => 100]],
                    $page(40, '/services'), ...$format(25, 'audit'),
                ],
            ] + $formatForm,
            [
                'at' => [1, '12:08'], 'status' => 'new', 'name' => 'Мария Белова', 'contact' => '@maria_belova', 'service_id' => 'consult', 'heard_from' => 'Увидела пост в Telegram-канале',
                'message' => 'Хочу обсудить продвижение студии.',
                'source_group' => 'telegram', 'source' => 'referral', 'referrer' => 'https://t.me', 'landing_page' => '/cases/personal-brand',
                'form_id' => 'contact_inline', 'form_type' => 'inline', 'page' => '/', 'cta_source' => 'inline_form', 'section_id' => 'contact', 'ua' => self::IPHONE,
                'journey' => [$page(132, '/cases/personal-brand', 'case'), $page(60, '/')],
            ],
            [
                'at' => [1, '10:24'], 'status' => 'new', 'name' => 'Илья Миронов', 'contact' => 'ilya@example.com', 'service_id' => 'strategy',
                'message' => 'Нужна стратегия для нового бренда.',
                'source_group' => 'yandex', 'source' => 'referral', 'referrer' => 'https://yandex.ru', 'landing_page' => '/practice/visual/tangens', 'ua' => self::MAC,
                'journey' => [
                    $page(248, '/practice/visual/tangens', 'portfolio'), $visual(248, 'tangens', 'TANGENS — спортивный бренд', '111111'),
                    $page(180, '/practice/visual', 'portfolio'), $visual(170, 'le-mondo-delif', 'Бренд Le mondo d’Elif', '1111100'),
                    $page(120, '/practice/design', 'portfolio'),
                    [110, ['type' => 'work', 'path' => '/practice/design', 'id' => 'stories_hr-expert', 'kind' => 'stories', 'title' => 'HR-эксперт · Прогрев — экспертность через разбор кейса', 'slides' => '1111']],
                    $page(50, '/services'), ...$format(30, 'strategy'),
                ],
            ] + $formatForm,
            [
                // Без согласия на аналитику: ни источника, ни пути, ни ClientID — только форма и согласие на обработку
                'at' => [2, '18:36'], 'status' => 'in_progress', 'name' => 'Елена Орлова', 'contact' => 'elena@example.com', 'service_id' => 'manage',
                'message' => 'Ищем руководителя проекта.', 'source_group' => null,
                'form_id' => 'contact_inline', 'form_type' => 'inline', 'page' => '/about', 'cta_source' => 'inline_form', 'section_id' => 'contact', 'ua' => self::MAC,
                'notes' => [[40, 'Созвон в понедельник в 11:00.']], 'journey' => [],
            ],
            [
                'at' => [2, '15:21'], 'status' => 'closed', 'name' => 'Максим Соколов', 'contact' => 'max@example.com', 'service_id' => 'single',
                'message' => 'Интересует съёмка каталога.',
                'source_group' => 'vk', 'source' => 'utm', 'landing_page' => '/practice/visual/producing-blog', 'utm_source' => 'vk', 'utm_medium' => 'social', 'utm_campaign' => 'post_portfolio', 'ua' => self::IPHONE,
                'notes' => [[180, 'Нужен только фотограф, без продюсирования. Отказ.']],
                'journey' => [
                    $page(197, '/practice/visual/producing-blog', 'portfolio'), $visual(197, 'producing-blog', 'Продюсирование лайфстайл-съёмки для личного блога', '1111111'),
                    $visual(130, 'producing-seller', 'Селлер, наставник WB', '11110000'),
                    $page(60, '/services'), ...$format(45, 'single'),
                ],
            ] + $formatForm,
            [
                'at' => [3, '16:05'], 'status' => 'in_progress', 'name' => 'Вера Волкова', 'contact' => '@vera_volkova', 'service_id' => 'consult',
                'message' => 'Как лучше запустить новый продукт?',
                'source_group' => 'telegram', 'source' => 'utm', 'landing_page' => '/practice/reels', 'utm_source' => 'tg', 'utm_medium' => 'channel', 'ua' => self::IPHONE,
                'form_id' => 'contact_modal', 'form_type' => 'modal', 'page' => '/practice/design', 'cta_source' => 'header', 'cta_text' => 'Обсудить задачу', 'cta_id' => 'header_cta',
                'journey' => [
                    $page(90, '/practice/reels', 'portfolio'),
                    [75, ['type' => 'video', 'path' => '/practice/reels', 'id' => '-243850647_456239028', 'title' => 'Мастер-класс «Клубника в шоколаде»', 'percent' => 45]],
                    $page(60, '/practice/design', 'portfolio'),
                    [50, ['type' => 'work', 'path' => '/practice/design', 'id' => 'stories_acecase', 'kind' => 'stories', 'title' => 'AceCase · Доказательство качества', 'slides' => '111000000']],
                    [20, ['type' => 'cta', 'path' => '/practice/design', 'kind' => 'header', 'title' => 'Обсудить задачу']],
                ],
            ],
            [
                'at' => [3, '11:17'], 'status' => 'closed', 'name' => 'Олег Лебедев', 'contact' => 'oleg@example.com', 'service_id' => 'audit',
                'message' => 'Нужен аудит рекламных каналов.',
                'source_group' => 'yandex', 'source' => 'utm', 'landing_page' => '/services', 'utm_source' => 'yandex', 'utm_medium' => 'cpc', 'utm_campaign' => 'audit_search', 'utm_term' => 'аудит smm',
                'ua' => self::MAC, 'notes' => [[60, 'Провела аудит, отправила отчёт.'], [2900, 'Оплата получена, закрываю.']],
                'journey' => [
                    $page(303, '/services'), $page(250, '/cases/acecase-b2b', 'case'), $page(180, '/cases/acecase-b2c', 'case'),
                    [170, ['type' => 'contact', 'path' => '/cases/acecase-b2c', 'kind' => 'telegram']],
                    $page(100, '/approach'), $page(60, '/services'), ...$format(45, 'audit'),
                ],
            ] + $formatForm,
            [
                // Заведена вручную: звонок по рекомендации
                'at' => [0, null], 'status' => 'new', 'name' => 'Ксения Морозова', 'contact' => '+7 999 123-45-67', 'service_id' => 'consult', 'heard_from' => 'Рекомендация Анны Крыловой',
                'message' => 'Позвонила по рекомендации Анны Крыловой. Нужна консультация по запуску онлайн-школы.',
                'source_group' => 'referral', 'form_type' => LeadAdminQuery::FORM_MANUAL, 'page' => '', 'journey' => [], 'manual' => true,
                'notes' => [[5, 'Договорились созвониться в пятницу.']],
            ],
        ];
    }

    /** @param array<string, mixed> $lead */
    private function insert(array $lead): int
    {
        $created = $this->createdAt(...$lead['at']);
        $journey = array_map(static fn (array $s) => ['at' => self::utc($created->modify("-{$s[0]} seconds"))] + $s[1], $lead['journey']);
        $row = array_intersect_key($lead, array_flip([
            'status', 'name', 'contact', 'message', 'heard_from', 'page', 'form_id', 'form_type', 'cta_id', 'cta_source', 'cta_text', 'section_id', 'service_id',
            'landing_page', 'source', 'referrer', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'source_group',
        ]));
        $row += [
            'created_at' => $created,
            'origin_page_path' => $lead['form_type'] === LeadAdminQuery::FORM_MANUAL ? null : $lead['page'],
            'client_id' => null === $lead['source_group'] || isset($lead['manual']) ? null : (string) (1734000000000000000 + crc32($lead['name'])),
            'journey' => $journey ? json_encode($journey, \JSON_UNESCAPED_UNICODE | \JSON_UNESCAPED_SLASHES | \JSON_THROW_ON_ERROR) : null,
            'request_hash' => self::MARK,
        ];
        $columns = array_keys($row);
        $id = (int) $this->db->fetchOne(
            \sprintf('INSERT INTO lead (%s) VALUES (%s) RETURNING id', implode(', ', $columns), implode(', ', array_map(
                static fn (string $c) => 'journey' === $c ? 'CAST(:journey AS jsonb)' : ':'.$c,
                $columns,
            ))),
            $row,
            ['created_at' => Types::DATETIMETZ_IMMUTABLE],
        );

        if (!isset($lead['manual'])) {
            $this->db->insert('consent_log', [
                'lead_id' => $id, 'created_at' => $created, 'ip' => '203.0.113.'.(10 + $id % 200), 'user_agent' => $lead['ua'],
                'page_url' => self::SITE.$lead['page'], 'consent_version' => $this->consentVersion,
            ], ['created_at' => Types::DATETIMETZ_IMMUTABLE]);
        }
        foreach ($lead['notes'] ?? [] as [$minutes, $body]) {
            $this->db->insert('lead_note', ['lead_id' => $id, 'created_at' => min($created->modify("+{$minutes} minutes"), $this->now()), 'body' => $body], ['created_at' => Types::DATETIMETZ_IMMUTABLE]);
        }

        return $id;
    }

    /** N дней назад в указанное московское время; null — 40 минут назад. */
    private function createdAt(int $daysAgo, ?string $time): \DateTimeImmutable
    {
        if (null === $time) {
            return $this->now()->modify('-40 minutes');
        }
        $date = new \DateTimeImmutable("today -{$daysAgo} days {$time}", new \DateTimeZone(Labels::TIMEZONE));

        return $date->setTimezone(new \DateTimeZone('UTC'));
    }

    private function now(): \DateTimeImmutable
    {
        return new \DateTimeImmutable('now', new \DateTimeZone('UTC'));
    }

    private static function utc(\DateTimeImmutable $date): string
    {
        return $date->format('Y-m-d\TH:i:s\Z');
    }
}
