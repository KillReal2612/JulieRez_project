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
        self::assertSame('job_chats', SourceGroup::classify('utm', 'mari_vacancies', null, 'job_chat'));
        self::assertSame('influencer', SourceGroup::classify('utm', 'danya_volk', null, 'influencer_paid'));
        self::assertSame('influencer', SourceGroup::classify('utm', 'danya_volk', null, 'Influencer_free'));
        self::assertSame('threads', SourceGroup::classify('utm', 'threads', null, 'social'));
        self::assertSame('telegram', SourceGroup::classify('utm', 'telegram', null, 'social'));
        self::assertSame('other', SourceGroup::classify('utm', 'tiktok', null, 'social'));
        self::assertSame('threads', SourceGroup::classify('referral', null, 'https://www.threads.net/@julierez', null));
        self::assertSame('direct', SourceGroup::classify('direct', null, null, null));
    }
}
