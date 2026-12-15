// Иконки сайта из аватара шапки (SEO_SPEC §5.3, §5.4). Запуск: node scripts/build-icons.mjs
import sharp from 'sharp';
import { writeFile } from 'node:fs/promises';

const SRC = new URL('../src/assets/images/avatar.jpg', import.meta.url).pathname;
const OUT = new URL('../public/', import.meta.url).pathname;

// Та же пропорция скругления, что у аватара в шапке (12 из 53 px).
const faviconShape = (size) => `<rect width="${size}" height="${size}" rx="${size * 12 / 53}" fill="#fff"/>`;

async function favicon(size) {
  const mask = Buffer.from(`<svg width="${size}" height="${size}">${faviconShape(size)}</svg>`);
  return sharp(SRC).resize(size, size).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
}

const circle = (size) =>
  Buffer.from(`<svg width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="#fff"/></svg>`);

async function round(size) {
  return sharp(SRC).resize(size, size).composite([{ input: circle(size), blend: 'dest-in' }]).png().toBuffer();
}

async function onBackground(size, inner, bg, roundInner) {
  const img = roundInner ? await round(inner) : await sharp(SRC).resize(inner, inner).png().toBuffer();
  const off = Math.round((size - inner) / 2);
  return sharp({ create: { width: size, height: size, channels: 4, background: bg } })
    .composite([{ input: img, left: off, top: off }])
    .flatten({ background: bg })
    .png()
    .toBuffer();
}

// ICO с PNG-кадрами 16/32/48
async function ico(sizes) {
  const pngs = await Promise.all(sizes.map(favicon));
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(sizes.length, 4);
  let offset = 6 + 16 * sizes.length;
  const entries = sizes.map((s, i) => {
    const e = Buffer.alloc(16);
    e.writeUInt8(s >= 256 ? 0 : s, 0);
    e.writeUInt8(s >= 256 ? 0 : s, 1);
    e.writeUInt16LE(1, 4);
    e.writeUInt16LE(32, 6);
    e.writeUInt32LE(pngs[i].length, 8);
    e.writeUInt32LE(offset, 12);
    offset += pngs[i].length;
    return e;
  });
  return Buffer.concat([header, ...entries, ...pngs]);
}

const webp64 = await sharp(SRC).resize(64, 64).webp({ quality: 70 }).toBuffer();
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><clipPath id="c">${faviconShape(64)}</clipPath></defs><image width="64" height="64" clip-path="url(#c)" href="data:image/webp;base64,${webp64.toString('base64')}"/></svg>`;

await writeFile(OUT + 'favicon.ico', await ico([16, 32, 48]));
await writeFile(OUT + 'icon.svg', svg);
await writeFile(OUT + 'favicon-120.png', await favicon(120));
await writeFile(OUT + 'icon-192.png', await round(192));
await writeFile(OUT + 'icon-512.png', await round(512));
await writeFile(OUT + 'apple-touch-icon.png', await onBackground(180, 156, '#F5F5F7', false));
await writeFile(OUT + 'icon-512-maskable.png', await onBackground(512, 410, '#CED9B5', true));
await writeFile(
  OUT + 'site.webmanifest',
  JSON.stringify(
    {
      name: 'Юлия Резниченко — маркетолог',
      short_name: 'Ю. Резниченко',
      description: 'SMM · Контент · Стратегия · Аналитика',
      lang: 'ru',
      start_url: '/',
      scope: '/',
      display: 'browser',
      background_color: '#F5F5F7',
      theme_color: '#F5F5F7',
      icons: [
        { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
        { src: '/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    null,
    2,
  ) + '\n',
);
console.log(`icons ok, icon.svg ${svg.length} B`);
