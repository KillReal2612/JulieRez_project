import { encode } from 'uqr';

/**
 * QR-код короткой ссылки в стиле сайта (утверждено Юлей 2026-12-19, Figma — секция «UTM · QR-коды — варианты на выбор»).
 * Матрицу считает uqr, рисуем сами: точки, углы, фото в центре, обводка, рамка-видоискатель, подпись.
 */
export type DotShape = 'square' | 'dot' | 'rounded';
export type EyeShape = 'square' | 'rounded' | 'circle';

export interface QrStyle {
  dots: string;
  eyes: string;
  bg: string;
  /** Точки переливаются из цвета точек в цвет углов. */
  gradient: boolean;
  dotShape: DotShape;
  eyeShape: EyeShape;
  /** Фото Юли в центре. */
  photo: boolean;
  /** Рамка вокруг фото цвета углов. */
  frame: boolean;
  /** Уголки вокруг кода, как в видоискателе камеры. */
  viewfinder: boolean;
  /** Тёмная плашка с подписью «Наведите камеру» и ссылкой. */
  caption: boolean;
}

/** По умолчанию — «Точки», углы шалфей, фото без обводки. */
export const QR_DEFAULT: QrStyle = {
  dots: '#1a1a1a', eyes: '#727d59', bg: '#ffffff', gradient: false, dotShape: 'dot', eyeShape: 'rounded',
  photo: true, frame: false, viewfinder: false, caption: false,
};

export const QR_PRESETS: { label: string; style: QrStyle }[] = [
  { label: 'Шалфей', style: QR_DEFAULT },
  { label: 'Чёрный', style: { ...QR_DEFAULT, eyes: '#1a1a1a' } },
  { label: 'Видоискатель', style: { ...QR_DEFAULT, eyes: '#1a1a1a', photo: false, viewfinder: true } },
  { label: 'Градиент', style: { ...QR_DEFAULT, dots: '#43356e', eyes: '#8a461a', gradient: true } },
  { label: 'Классика', style: { ...QR_DEFAULT, eyes: '#1a1a1a', dotShape: 'square', eyeShape: 'square', photo: false } },
  { label: 'Тёмный', style: { ...QR_DEFAULT, bg: '#1a1a1a', dots: '#ced9b5', eyes: '#b2d484' } },
  { label: 'Наклейка', style: { ...QR_DEFAULT, caption: true } },
];

/** Палитры — токены сайта (site/src/styles/tokens.css); «+» в окне открывает любой цвет. */
export const DOT_COLORS = ['#1a1a1a', '#553631', '#43356e', '#8a461a', '#727d59', '#cf2e2e'];
export const EYE_COLORS = ['#727d59', '#1a1a1a', '#6b8a3a', '#553631', '#43356e', '#cf2e2e'];
export const BG_COLORS = ['#ffffff', '#f5f5f7', '#ced9b5', '#d9cab5', '#1a1a1a'];

const HEX = /^#[0-9a-f]{6}$/i;
const SANS = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif";

/** Стиль из localStorage или подставленный руками: только известные поля и корректные цвета. */
export function normalizeStyle(raw: unknown): QrStyle {
  const s = { ...QR_DEFAULT };
  if (!raw || typeof raw !== 'object') return s;
  const r = raw as Record<string, unknown>;
  for (const k of ['dots', 'eyes', 'bg'] as const) if (typeof r[k] === 'string' && HEX.test(r[k] as string)) s[k] = (r[k] as string).toLowerCase();
  for (const k of ['gradient', 'photo', 'frame', 'viewfinder', 'caption'] as const) if (typeof r[k] === 'boolean') s[k] = r[k] as boolean;
  if (['square', 'dot', 'rounded'].includes(r['dotShape'] as string)) s.dotShape = r['dotShape'] as DotShape;
  if (['square', 'rounded', 'circle'].includes(r['eyeShape'] as string)) s.eyeShape = r['eyeShape'] as EyeShape;
  return s;
}

export const sameStyle = (a: QrStyle, b: QrStyle) => (Object.keys(a) as (keyof QrStyle)[]).every((k) => a[k] === b[k]);

// ── Контраст (WCAG) ──────────────────────────────────────────────────────
function luminance(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/** Чем стиль рискует при сканировании. */
export function qrWarnings(s: QrStyle): string[] {
  const out: string[] = [];
  if (contrast(s.dots, s.bg) < 3) out.push('Точки почти сливаются с фоном — камера может не считать. Возьмите цвет темнее или фон светлее.');
  if (contrast(s.eyes, s.bg) < 2.2) out.push('Углы слишком светлые для этого фона — камера может их не найти.');
  if (luminance(s.bg) < luminance(s.dots)) out.push('Светлый код на тёмном фоне читают не все сканеры — проверьте телефоном.');
  return out;
}

// ── Геометрия ────────────────────────────────────────────────────────────
const n2 = (v: number) => Math.round(v * 100) / 100;
function rr(x: number, y: number, w: number, h: number, r: number, reverse = false): string {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  if (r === 0) return reverse ? `M${n2(x)} ${n2(y)}v${n2(h)}h${n2(w)}v${n2(-h)}z` : `M${n2(x)} ${n2(y)}h${n2(w)}v${n2(h)}h${n2(-w)}z`;
  const a = (dx: number, dy: number) => `a${n2(r)} ${n2(r)} 0 0 ${reverse ? 0 : 1} ${n2(dx)} ${n2(dy)}`;
  return reverse
    ? `M${n2(x + r)} ${n2(y)}${a(-r, r)}v${n2(h - 2 * r)}${a(r, r)}h${n2(w - 2 * r)}${a(r, -r)}v${n2(-(h - 2 * r))}${a(-r, -r)}z`
    : `M${n2(x + r)} ${n2(y)}h${n2(w - 2 * r)}${a(r, r)}v${n2(h - 2 * r)}${a(-r, r)}h${n2(-(w - 2 * r))}${a(-r, -r)}v${n2(-(h - 2 * r))}${a(r, -r)}z`;
}
const circle = (cx: number, cy: number, r: number, reverse = false) =>
  `M${n2(cx - r)} ${n2(cy)}a${n2(r)} ${n2(r)} 0 1 ${reverse ? 1 : 0} ${n2(2 * r)} 0a${n2(r)} ${n2(r)} 0 1 ${reverse ? 1 : 0} ${n2(-2 * r)} 0z`;
const odd = (v: number) => (Math.round(v) % 2 ? Math.round(v) : Math.round(v) + 1);

/**
 * SVG-код QR. size — сторона квадрата кода в px (с подписью картинка выше).
 * photo — data:-URL фото (внешние ссылки в <img> из SVG не грузятся).
 */
export function qrSvg(text: string, s: QrStyle, photo: string | null, size = 1000): string {
  const withPhoto = s.photo && !!photo;
  const qr = encode(text, { ecc: withPhoto ? 'H' : 'Q', border: 0 });
  const n = qr.size;
  const quiet = s.viewfinder ? 4.5 : 2;
  const pad = s.caption ? Math.round(size * 0.05) : 0;
  const S = size - 2 * pad;
  const m = S / (n + 2 * quiet);
  const at = (i: number) => (i + quiet) * m;

  const hole = withPhoto ? Math.min(n - 16, odd(n * (s.frame ? 0.32 : 0.26))) : 0;
  const h0 = (n - hole) / 2;
  const isEye = (x: number, y: number) => (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7);
  const inHole = (x: number, y: number) => hole > 0 && x >= h0 && x < h0 + hole && y >= h0 && y < h0 + hole;

  let dots = '';
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (!qr.data[y][x] || isEye(x, y) || inHole(x, y)) continue;
      const px = at(x), py = at(y);
      if (s.dotShape === 'square') dots += rr(px, py, m + 0.04, m + 0.04, 0);
      else if (s.dotShape === 'dot') dots += circle(px + m / 2, py + m / 2, m * 0.45);
      else dots += rr(px + m * 0.05, py + m * 0.05, m * 0.9, m * 0.9, m * 0.32);
    }
  }

  const [ro, ri, rp] = s.eyeShape === 'square' ? [0, 0, 0] : s.eyeShape === 'circle' ? [3.5, 2.5, 1.5] : [1.6, 0.9, 0.7];
  let eyes = '', pupils = '';
  for (const [ex, ey] of [[0, 0], [n - 7, 0], [0, n - 7]]) {
    const px = at(ex), py = at(ey);
    eyes += rr(px, py, 7 * m, 7 * m, ro * m) + rr(px + m, py + m, 5 * m, 5 * m, ri * m, true);
    pupils += rr(px + 2 * m, py + 2 * m, 3 * m, 3 * m, rp * m);
  }

  // фото и обводка: у круглых углов — круглые
  let frame = '', photoEl = '', clip = '';
  if (withPhoto) {
    const c = at(h0) + (hole * m) / 2;
    const round = s.eyeShape === 'circle';
    const ps = (s.frame ? hole - 5 : hole - 2) * m;
    if (s.frame) {
      const fs = (hole - 1) * m, f0 = c - fs / 2;
      frame = round ? circle(c, c, fs / 2) + circle(c, c, fs / 2 - m, true) : rr(f0, f0, fs, fs, 1.9 * m) + rr(f0 + m, f0 + m, fs - 2 * m, fs - 2 * m, 1.2 * m, true);
    }
    const p0 = c - ps / 2, pr = round ? ps / 2 : (s.frame ? 1.1 : 1.6) * m;
    clip = `<clipPath id="qr-photo"><rect x="${n2(p0)}" y="${n2(p0)}" width="${n2(ps)}" height="${n2(ps)}" rx="${n2(pr)}"/></clipPath>`;
    photoEl = `<image href="${photo}" x="${n2(p0)}" y="${n2(p0)}" width="${n2(ps)}" height="${n2(ps)}" preserveAspectRatio="xMidYMid slice" clip-path="url(#qr-photo)"/>`;
  }

  // уголки видоискателя — в поле вокруг кода
  let finder = '';
  if (s.viewfinder) {
    const e = 1.1 * m, len = S * 0.17, r = 2.2 * m, w = 0.5 * m;
    const corner = (x: number, y: number, sx: number, sy: number) =>
      `M${n2(x)} ${n2(y + sy * len)}V${n2(y + sy * r)}A${n2(r)} ${n2(r)} 0 0 ${sx * sy > 0 ? 1 : 0} ${n2(x + sx * r)} ${n2(y)}H${n2(x + sx * len)}`;
    finder = `<path d="${corner(e, e, 1, 1)}${corner(S - e, e, -1, 1)}${corner(e, S - e, 1, -1)}${corner(S - e, S - e, -1, -1)}" fill="none" stroke="${s.eyes}" stroke-width="${n2(w)}" stroke-linecap="round"/>`;
  }

  const gradient = s.gradient
    ? `<linearGradient id="qr-grad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${s.dots}"/><stop offset="1" stop-color="${s.eyes}"/></linearGradient>`
    : '';
  const code =
    `<rect width="${n2(S)}" height="${n2(S)}" rx="${n2(S * 0.06)}" fill="${s.bg}"/>` +
    `<path d="${dots}" fill="${s.gradient ? 'url(#qr-grad)' : s.dots}"/>` +
    `<path d="${eyes}" fill="${s.eyes}" fill-rule="evenodd"/><path d="${pupils}" fill="${s.eyes}"/>` +
    (frame ? `<path d="${frame}" fill="${s.eyes}" fill-rule="evenodd"/>` : '') + photoEl + finder;
  const defs = gradient || clip ? `<defs>${gradient}${clip}</defs>` : '';

  if (!s.caption) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${n2(S)} ${n2(S)}">${defs}${code}</svg>`;
  }
  // подпись отступает от кода, чтобы не сливаться с ним: зазор ≈ 7 % стороны до верха букв
  const titleFs = size * 0.075, urlFs = size * 0.042;
  const titleY = size - pad + size * 0.07 + titleFs * 0.72;
  const urlY = titleY + size * 0.075;
  const H = Math.round(urlY + size * 0.07);
  const url = text.replace(/^https?:\/\//, '');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${H}" viewBox="0 0 ${size} ${H}">${defs}` +
    `<rect width="${size}" height="${H}" rx="${n2(size * 0.08)}" fill="#1a1a1a"/>` +
    `<g transform="translate(${pad} ${pad})">${code}</g>` +
    `<text x="${size / 2}" y="${n2(titleY)}" text-anchor="middle" font-family="${SANS}" font-weight="700" font-size="${n2(titleFs)}" fill="#ffffff">Наведите камеру</text>` +
    `<text x="${size / 2}" y="${n2(urlY)}" text-anchor="middle" font-family="${SANS}" font-size="${n2(urlFs)}" fill="#ced9b5">${escapeXml(url)}</text>` +
    `</svg>`
  );
}

const escapeXml = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const svgDataUrl = (svg: string) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);

/** PNG из SVG; через data:-URL — CSP админки пускает в img только self и data:. */
export async function svgToPng(svg: string, width: number): Promise<Blob> {
  const img = new Image();
  img.src = svgDataUrl(svg);
  await img.decode();
  const scale = width / img.naturalWidth;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.naturalWidth * scale);
  canvas.height = Math.round(img.naturalHeight * scale);
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('png'))), 'image/png'));
}

/** Фото для центра (public/qr-photo.jpg) как data:-URL, один раз за сессию. */
let photoCache: Promise<string | null> | null = null;
export function loadQrPhoto(): Promise<string | null> {
  photoCache ??= fetch('/qr-photo.jpg')
    .then((r) => (r.ok ? r.blob() : Promise.reject()))
    .then((b) => new Promise<string>((resolve) => { const fr = new FileReader(); fr.onload = () => resolve(fr.result as string); fr.readAsDataURL(b); }))
    .catch(() => (photoCache = null));
  return photoCache;
}

/** Проверка камерой браузера (BarcodeDetector есть в Chrome на macOS и Android; в Safari — нет → null). */
export async function scanCheck(png: Blob, expected: string): Promise<boolean | null> {
  const Detector = (globalThis as { BarcodeDetector?: new (o: { formats: string[] }) => { detect(i: ImageBitmapSource): Promise<{ rawValue: string }[]> } }).BarcodeDetector;
  if (!Detector) return null;
  try {
    const found = await new Detector({ formats: ['qr_code'] }).detect(await createImageBitmap(png));
    return found.some((f) => f.rawValue === expected);
  } catch {
    return null;
  }
}
