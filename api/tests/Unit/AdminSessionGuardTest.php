<?php

declare(strict_types=1);

namespace App\Tests\Unit;

use App\Admin\Security\AdminSessionGuard;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Session\Session;
use Symfony\Component\HttpFoundation\Session\Storage\MetadataBag;
use Symfony\Component\HttpFoundation\Session\Storage\MockArraySessionStorage;
use Symfony\Component\HttpKernel\Event\RequestEvent;
use Symfony\Component\HttpKernel\HttpKernelInterface;

final class AdminSessionGuardTest extends TestCase
{
    /** @return iterable<string, array{int, int, bool}> создана N секунд назад, последний запрос M секунд назад, жива ли */
    public static function ages(): iterable
    {
        yield 'активная' => [3600, 60, true];
        yield '31 минута без действий' => [3600, 31 * 60, false];
        yield 'больше 12 часов с входа' => [13 * 3600, 60, false];
    }

    #[DataProvider('ages')]
    public function testSessionLifetime(int $createdAgo, int $lastUsedAgo, bool $alive): void
    {
        $storage = new MockArraySessionStorage('jr_admin', new MetadataBag());
        $storage->setSessionData([
            '_sf2_meta' => ['c' => time() - $createdAgo, 'u' => time() - $lastUsedAgo, 'l' => 0],
            '_sf2_attributes' => ['_security_admin' => 'token'],
        ]);
        $session = new Session($storage);

        $request = Request::create('/api/admin/me', cookies: ['jr_admin' => 'abc']);
        $request->setSession($session);

        (new AdminSessionGuard([]))->onRequest(new RequestEvent($this->createStub(HttpKernelInterface::class), $request, HttpKernelInterface::MAIN_REQUEST));

        self::assertSame($alive, $session->has('_security_admin'));
    }
}
