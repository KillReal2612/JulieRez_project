<?php

declare(strict_types=1);

namespace App\Link;

use Doctrine\DBAL\Connection;
use Symfony\Component\DependencyInjection\Attribute\Autowire;

/**
 * Файлы-маркеры коротких ссылок для nginx: пустой файл с именем slug на каждую ссылку из базы (и выключенную — она ведёт на главную).
 * nginx отдаёт адрес из одного сегмента в php-fpm, только если маркер есть (`location @shortlink`, deploy/nginx/julierez.ru.conf):
 * сканеры ботов (/wp-login, /phpmyadmin…) получают 404 от nginx и не доходят до PHP и базы.
 *
 * Пересборка — после создания ссылки (AdminLinkController) и при каждой выкладке (`app:links:sync` в deploy.sh).
 * Каталог не задан (SHORTLINK_MARKERS_DIR пусто — локальная разработка) — ничего не делает.
 */
final class ShortLinkMarkers
{
    public function __construct(
        private readonly Connection $db,
        #[Autowire('%env(default::SHORTLINK_MARKERS_DIR)%')] private readonly ?string $dir,
    ) {
    }

    public function enabled(): bool
    {
        return null !== $this->dir && '' !== trim($this->dir);
    }

    /** @return array{added: int, removed: int} */
    public function sync(): array
    {
        if (!$this->enabled()) {
            return ['added' => 0, 'removed' => 0];
        }
        $dir = rtrim((string) $this->dir, '/');
        if (!is_dir($dir) && !mkdir($dir, 0755, true) && !is_dir($dir)) {
            throw new \RuntimeException("Не удалось создать каталог маркеров {$dir}");
        }
        @chmod($dir, 0755);   // nginx (www-data) читает каталог

        $want = array_fill_keys(array_filter(
            $this->db->fetchFirstColumn('SELECT slug FROM short_link'),
            static fn (string $slug) => 1 === preg_match(ShortLinkInput::SLUG, $slug),
        ), true);
        $have = [];
        foreach (scandir($dir) ?: [] as $file) {
            if (1 === preg_match(ShortLinkInput::SLUG, $file)) {   // чужие файлы (.gitkeep и т. п.) не трогаем
                $have[$file] = true;
            }
        }

        $added = 0;
        foreach (array_diff_key($want, $have) as $slug => $_) {
            if (false === file_put_contents("{$dir}/{$slug}", '')) {
                throw new \RuntimeException("Не удалось создать маркер {$dir}/{$slug}");
            }
            @chmod("{$dir}/{$slug}", 0644);
            ++$added;
        }
        $removed = 0;
        foreach (array_diff_key($have, $want) as $slug => $_) {
            if (@unlink("{$dir}/{$slug}")) {
                ++$removed;
            }
        }

        return ['added' => $added, 'removed' => $removed];
    }
}
