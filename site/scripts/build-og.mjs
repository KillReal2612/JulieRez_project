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

// Кадр 1200:630 максимального размера вокруг точки фокуса (доли 0..1) — для шапок кейсов
const FOCUS = [
  { file: 'cases-acecase-b2b.jpg', src: 'assets/figma/image-8fcef8b5ad3b.jpg', fx: 0.5, fy: 0.56 },
  { file: 'cases-acecase-b2c.jpg', src: 'assets/figma/image-7867168a1bd6.png', fx: 0.5, fy: 0.3 },
  { file: 'cases-personal-brand.jpg', src: 'assets/figma/image-a25415edcf53.jpg', fx: 0.5, fy: 0.35 },
];
for (const f of FOCUS) {
  const { width: W, height: H } = await sharp(ROOT + f.src).metadata();
  const ratio = 1200 / 630;
  const width = Math.min(W, Math.round(H * ratio));
  const height = Math.round(width / ratio);
  const clamp = (v, max) => Math.max(0, Math.min(max, Math.round(v)));
  COVERS.push({ file: f.file, src: f.src, region: { left: clamp(W * f.fx - width / 2, W - width), top: clamp(H * f.fy - height / 2, H - height), width, height } });
}

for (const c of COVERS) {
  const info = await sharp(ROOT + c.src)
    .extract(c.region)
    .resize(1200, 630, { fit: 'cover' })
    .jpeg({ quality: 82, mozjpeg: true })
    .toFile(OUT + c.file);
  console.log(c.file, info.width + '×' + info.height, Math.round(info.size / 1024) + ' КБ');
}
