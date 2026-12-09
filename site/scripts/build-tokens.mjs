// Генерирует CSS из снимка Figma-токенов (src/styles/figma-tokens.json):
//   src/styles/tokens.css      — цвета и радиусы (CSS-переменные)
//   src/styles/typography.css  — классы текстовых стилей .t-*
// Запуск: npm run tokens. Сгенерированные файлы руками не править.

import { readFile, writeFile } from 'node:fs/promises';

const root = new URL('../src/styles/', import.meta.url);
const tokens = JSON.parse(await readFile(new URL('figma-tokens.json', root), 'utf8'));

// Ширины макетов: mobile 390, desktop 1440. Между ними размеры интерполируются (clamp),
// на самих макетных ширинах значения совпадают с Figma 1 в 1.
const VW_MIN = 390;
const VW_MAX = 1440;

const header = (what) =>
  `/* Сгенерировано scripts/build-tokens.mjs из figma-tokens.json (${tokens.exported}). ${what} Не править руками. */\n`;

// --- Цвета и радиусы ---

const varName = (figmaName) => '--' + figmaName.replace(/^primitive\//, '').replaceAll('/', '-');

const colorLines = tokens.color.map(([name, hex, alias, description]) => {
  const value = alias ? `var(${varName(alias)})` : hex;
  const comment = description ? ` /* ${description} */` : '';
  return `  ${varName(name)}: ${value};${comment}`;
});

const radiusLines = tokens.dimension.map(([name, px, alias, description]) => {
  const value = alias ? `var(${varName(alias)})` : `${px}px`;
  const comment = description ? ` /* ${description} */` : '';
  return `  ${varName(name)}: ${value};${comment}`;
});

const tokensCss =
  header('Цвета (Color / Light) и радиусы (Dimension).') +
  ':root {\n' +
  '  /* Color */\n' +
  colorLines.join('\n') +
  '\n\n  /* Dimension */\n' +
  radiusLines.join('\n') +
  '\n}\n';

// --- Типографика ---

const WEIGHTS = { Thin: 100, Light: 300, Regular: 400, Medium: 500, 'Semi Bold': 600, Bold: 700 };

function parseFace(face) {
  const italic = face.includes('Italic');
  const weightName = face.replace('Italic', '').trim() || 'Regular';
  const weight = WEIGHTS[weightName];
  if (!weight) throw new Error(`Неизвестное начертание: ${face}`);
  return { weight, italic };
}

const rem = (px) => `${+(px / 16).toFixed(4)}rem`;

// Значение, линейно растущее от mobile (VW_MIN) к desktop (VW_MAX).
function fluid(mobilePx, desktopPx) {
  if (mobilePx === desktopPx) return rem(desktopPx);
  const slope = (desktopPx - mobilePx) / (VW_MAX - VW_MIN);
  const intercept = mobilePx - slope * VW_MIN;
  const lo = Math.min(mobilePx, desktopPx);
  const hi = Math.max(mobilePx, desktopPx);
  const vw = +(slope * 100).toFixed(4);
  const sign = vw < 0 ? '-' : '+';
  return `clamp(${rem(lo)}, ${rem(intercept)} ${sign} ${Math.abs(vw)}vw, ${rem(hi)})`;
}

function lineHeight(mobile, desktop) {
  // Проценты (Wordmark 90 %) — безразмерный множитель.
  if (typeof desktop === 'string' || typeof mobile === 'string') {
    const d = parseFloat(desktop) / 100;
    const m = parseFloat(mobile) / 100;
    if (d !== m) throw new Error('Разные процентные line-height у пары стилей');
    return String(d);
  }
  return fluid(mobile, desktop);
}

const letterSpacing = (v) => (v === 0 ? null : `${parseFloat(v) / 100}em`);

const className = (name) =>
  '.t-' +
  name
    .replace(/^Mobile\//, '')
    .toLowerCase()
    .replaceAll('/', '-')
    .replaceAll(' ', '-');

const byName = new Map(tokens.textStyles.map((s) => [s[0], s]));
const rules = [];

for (const style of tokens.textStyles) {
  const [name] = style;
  const isMobile = name.startsWith('Mobile/');
  const desktop = isMobile ? byName.get(name.slice('Mobile/'.length)) : style;
  const mobile = isMobile ? style : byName.get('Mobile/' + name);
  if (isMobile && desktop) continue; // пара уже обработана со стороны desktop

  const d = desktop ?? mobile;
  const m = mobile ?? desktop;
  const face = parseFace(d[1]);
  const faceM = parseFace(m[1]);
  if (face.weight !== faceM.weight || face.italic !== faceM.italic) {
    throw new Error(`Начертания пары ${name} различаются`);
  }

  const decl = [
    `font-size: ${fluid(m[2], d[2])}`,
    `line-height: ${lineHeight(m[3], d[3])}`,
    `font-weight: ${face.weight}`,
  ];
  if (face.italic) decl.push('font-style: italic');
  const ls = letterSpacing(d[4]);
  if (letterSpacing(m[4]) !== ls) throw new Error(`letter-spacing пары ${name} различается`);
  if (ls) decl.push(`letter-spacing: ${ls}`);

  const source = [desktop && desktop[0], mobile && mobile[0]].filter(Boolean).join(' + ');
  rules.push(`/* ${source} */\n${className(name)} {\n  ${decl.join(';\n  ')};\n}`);
}

const typographyCss =
  header(`Текстовые стили: mobile ${VW_MIN} → desktop ${VW_MAX}, между ними — clamp().`) +
  '\n' +
  rules.join('\n\n') +
  '\n';

await writeFile(new URL('tokens.css', root), tokensCss);
await writeFile(new URL('typography.css', root), typographyCss);
console.log(`tokens.css: ${colorLines.length} цветов, ${radiusLines.length} радиусов; typography.css: ${rules.length} классов`);
