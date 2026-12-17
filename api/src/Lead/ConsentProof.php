<?php

declare(strict_types=1);

namespace App\Lead;

final readonly class ConsentProof
{
    public function __construct(
        public ?string $ip,
        public ?string $userAgent,
        public string $pageUrl,
        public string $version,
    ) {
    }
}
