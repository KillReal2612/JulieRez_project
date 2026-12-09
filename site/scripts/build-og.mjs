// Обложки для соцсетей 1200×630 JPEG ≤ 300 КБ (SEO_SPEC §4.1–4.2) — только кадрирование существующих фото.
// Лицо — в центральном квадрате 630×630. Запуск: node scripts/build-og.mjs
import sharp from 'sharp';

const ROOT = new URL('../../', import.meta.url).pathname;
const OUT = new URL('../public/og/', import.meta.url).pathname;

// region — область исходника (px), с пропорцией ≈ 1.905
const COVERS = [
  // портрет из героя Главной (тот же кадр, что аватар): лицо ≈ (1263, 1950)
  { file: 'default.jpg', src: 'assets/figma/image-e1ed4f2ee070.jpg', region: { left: 25, top: 1300, width: 2476, height: 1300 } },
  // фото из «Обо мне»: лицо ≈ (620, 564)
  { file: 'about.jpg', src: 'assets/figma/image-9ed78b27d006.png', region: { left: 0, top: 235, width: 1254, height: 658 } },
];

for (const c of COVERS) {
  const info = await sharp(ROOT + c.src)
    .extract(c.region)
    .resize(1200, 630, { fit: 'cover' })
    .jpeg({ quality: 82, mozjpeg: true })
    .toFile(OUT + c.file);
  console.log(c.file, info.width + '×' + info.height, Math.round(info.size / 1024) + ' КБ');
}
