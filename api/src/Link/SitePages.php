<?php

declare(strict_types=1);

namespace App\Link;

use Symfony\Component\DependencyInjection\Attribute\Autowire;

/**
 * Что лежит в корне собранного сайта (site/ в ветке release, рядом с api/). Короткая ссылка в корне не может совпадать
 * со страницей (about.html), папкой (cases/, og/, _astro/) или файлом (robots.txt, sitemap.xml, favicon.ico):
 * nginx сначала отдаёт их, и такая ссылка никогда бы не сработала. Ручного списка нет — новая страница защищается сама.
 */
final class SitePages
{
    public function __construct(
        #[Autowire('%env(default:app.site_dir:SITE_DIR)%')] private readonly string $dir,
    ) {
    }

    public function has(string $slug): bool
    {
        $dir = rtrim($this->dir, '/');

        // slug — только [a-z0-9-], в glob безопасен; {$slug}.* — страница и любой файл с этим именем
        return is_dir("{$dir}/{$slug}") || is_file("{$dir}/{$slug}") || [] !== (glob("{$dir}/{$slug}.*") ?: []);
    }
}
