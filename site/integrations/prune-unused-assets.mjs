// После сборки удаляет из dist/_astro картинки, на которые не ссылается ни одна страница, стиль или скрипт.
// Откуда они берутся: src/lib/images.ts подключает картинки шаблоном на всю папку assets-optimized/**,
// и Vite выкладывает исходник каждого найденного файла, даже если страница его не показывает
// (PNG-дубли страниц PDF, неиспользуемые кадры). На вид сайта не влияет: удаляются только файлы без ссылок.
import { readdir, readFile, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const TEXT = /\.(html|css|js|mjs|xml|json|webmanifest|txt)$/i;
const IMAGE = /\.(png|jpe?g|webp|avif|gif|svg)$/i;

/** @param {string} dir @returns {AsyncGenerator<string>} */
async function* files(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* files(path);
    else yield path;
  }
}

/** @returns {import('astro').AstroIntegration} */
export default function pruneUnusedAssets() {
  return {
    name: 'prune-unused-assets',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const root = fileURLToPath(dir);
        const texts = [];
        for await (const path of files(root)) if (TEXT.test(path)) texts.push(await readFile(path, 'utf8'));
        const blob = texts.join('\n');
        const assets = join(root, '_astro');
        let count = 0;
        let bytes = 0;
        for (const name of await readdir(assets)) {
          if (!IMAGE.test(name) || blob.includes(name) || blob.includes(encodeURI(name))) continue;
          const path = join(assets, name);
          bytes += (await stat(path)).size;
          await rm(path);
          count++;
        }
        logger.info(`удалено неиспользуемых картинок: ${count}, ${(bytes / 1048576).toFixed(1)} МБ`);
      },
    },
  };
}
