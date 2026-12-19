<?php

declare(strict_types=1);

namespace App\Tests\Unit;

use App\Lead\SourceGroup;
use PHPUnit\Framework\TestCase;

/** Группа источника заявки по схеме UTM Юли (2026-12-19). */
final class SourceGroupTest extends TestCase
{
    public function testGroupsBySchema(): void
    {
        self::assertSame('job_chats:mari_vacancies', SourceGroup::classify('utm', 'mari_vacancies', null, 'job_chat'));
        self::assertSame('influencer:danya_volk', SourceGroup::classify('utm', 'danya_volk', null, 'influencer_paid'));
        self::assertSame('influencer:danya_volk', SourceGroup::classify('utm', 'Danya_Volk ', null, 'Influencer_free'));
        self::assertSame('referral:anna_k', SourceGroup::classify('utm', 'anna_k', null, 'referral'));
        self::assertSame('threads', SourceGroup::classify('utm', 'threads', null, 'social'));
        self::assertSame('telegram', SourceGroup::classify('utm', 'telegram', null, 'social'));
        foreach (['tiktok', 'youtube', 'max', 'pinterest', 'email', 'offline'] as $platform) {
            self::assertSame($platform, SourceGroup::classify('utm', $platform, null, 'social'));
        }
        self::assertSame('offline', SourceGroup::classify('utm', 'qr', null, 'offline'), 'старые QR-ссылки');
        self::assertSame('other:rutube', SourceGroup::classify('utm', 'rutube', null, 'social'), 'новый источник — отдельной строкой');
        self::assertSame('other', SourceGroup::classify('utm', 'Мой канал', null, 'social'), 'метка не по схеме — просто «Другое»');
        self::assertSame('influencer', SourceGroup::classify('utm', 'имя блогера', null, 'influencer_paid'));
        self::assertSame('threads', SourceGroup::classify('referral', null, 'https://www.threads.net/@julierez', null));
        self::assertSame('youtube', SourceGroup::classify('referral', null, 'https://youtu.be/abc', null));
        self::assertSame('other', SourceGroup::classify('referral', null, 'https://example.com', null));
        self::assertSame('direct', SourceGroup::classify('direct', null, null, null));
    }

    public function testValidKeysAndLabels(): void
    {
        foreach (['vk', 'tiktok', 'influencer', 'influencer:danya_volk', 'job_chats:mari_vacancies', 'other:rutube', 'referral:anna_k'] as $key) {
            self::assertTrue(SourceGroup::isValid($key), $key);
        }
        foreach (['tv', 'vk:durov', 'influencer:', 'influencer:Даня', 'none', ''] as $key) {
            self::assertFalse(SourceGroup::isValid($key), $key);
        }
        self::assertSame('Блогеры · danya_volk', SourceGroup::label('influencer:danya_volk'));
        self::assertSame('TikTok', SourceGroup::label('tiktok'));
        self::assertSame('Нет данных', SourceGroup::label(null));
    }
}
