// Новогоднее настроение: формы снежных шапок и снежинки — те же построения, что в концепте Figma
// (секция «Новогоднее настроение — концепт на одной странице», 2515:27711). Используется и на сервере (кнопка), и в браузере.

/** Детерминированный генератор: у каждой шапки своя, но стабильная форма (не «прыгает» при пересчёте). */
export function seeded(seed: number): () => number {
  let s = Math.max(1, Math.floor(seed) % 2147483647);
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const q = (n: number) => Math.round(n * 10) / 10;

/** Снежинка-кристалл: 6 лучей с парой веточек, центр в (L, L). Рисуется обводкой. */
export function snowflakePath(L: number): string {
  let d = '';
  const c = L;
  for (let k = 0; k < 6; k++) {
    const a = ((90 + 60 * k) * Math.PI) / 180;
    const dx = Math.cos(a), dy = Math.sin(a);
    d += `M${q(c)} ${q(c)}L${q(c + L * dx)} ${q(c + L * dy)}`;
    const bx = c + 0.56 * L * dx, by = c + 0.56 * L * dy;
    for (const s of [-1, 1]) {
      const b = a + s * 0.72;
      d += `M${q(bx)} ${q(by)}L${q(bx + 0.34 * L * Math.cos(b))} ${q(by + 0.34 * L * Math.sin(b))}`;
    }
  }
  return d;
}

/**
 * Сугроб-пласт по рисунку Юли в Figma (2026-12-19, доска «Сугробы v4», 2515:44003): тонкий слой снега на верхней грани,
 * сверху — пологие бугры разной высоты, нижняя кромка почти ровная. Концы не выходят за карточку: снег ложится
 * на скругление угла и плавно сходит на нет; со стороны droop кончик опускается по углу чуть ниже.
 * round — элемент круглый (кнопка): снег лежит шапочкой на макушке и повторяет дугу.
 * Координаты элемента: (0, 0) — его левый верхний угол; в SVG они сдвинуты на (ox, oy).
 */
export function slabPath(
  W: number,
  t: number,
  radius: number,
  droop: 'left' | 'right' | 'none',
  rnd: () => number,
  round = false,
): { d: string; width: number; height: number; ox: number; oy: number } {
  const r = round ? W / 2 : Math.min(radius, W / 2);
  const B = 0.8; // нижняя кромка — чуть ниже грани, чтобы между снегом и карточкой не было щели
  /** высота кромки карточки на расстоянии x от бокового края (скруглённый угол) */
  const edgeY = (x: number) => (x < r ? r - Math.sqrt(Math.max(0, r * r - (r - x) * (r - x))) : 0);
  /** верхняя кромка элемента в точке x: снег лежит по ней (на круглой кнопке — по дуге) */
  const edge = (x: number) => Math.max(edgeY(x), edgeY(W - x));
  /** кончик: на скруглении угла, на глубине d; отступ от края — по форме угла (на круге — макушка, ~⅕ ширины от края) */
  const tip = (d: number) => {
    const ins = r > d ? r - Math.sqrt(r * r - (r - d) * (r - d)) : 4;
    const x = round ? W * 0.18 : Math.min(Math.max(ins, 3), W * 0.06);
    return { x, y: Math.max(B, edgeY(x)) };
  };
  const dDroop = Math.min(Math.max(r * 0.2, 1.5), 6);
  const L = tip(droop === 'left' ? dDroop : 0.8);
  const R = tip(droop === 'right' ? dDroop : 0.8);
  const E = Math.min(Math.max(t * 4.5, 16), 64, W * 0.2); // длина плавного угасания к концу

  const P: [number, number][] = [];
  // левый кончик и подъём
  P.push([L.x, L.y], [L.x + E * 0.12, B - t * 0.22], [L.x + E * 0.45, B - t * 0.45], [L.x + E, B - t * 0.62]);
  // пологие бугры сверху: высокие и пониже по очереди
  const x1 = W - R.x - E;
  const half = Math.min(Math.max(W * 0.085, 18), 48);
  let x = L.x + E;
  let peak = true;
  while (x1 - x > half * 1.3) {
    x += half * (0.8 + 0.4 * rnd());
    P.push([x, B - t * (peak ? 0.82 + 0.18 * rnd() : 0.5 + 0.1 * rnd())]);
    peak = !peak;
  }
  // правый спуск и кончик
  P.push([x1, B - t * 0.62], [W - R.x - E * 0.45, B - t * 0.45], [W - R.x - E * 0.12, B - t * 0.22], [W - R.x, R.y]);
  // нижняя кромка справа налево: у концов лежит по скруглению угла, в середине — едва заметная волна
  const dist = R.x + E * 0.3;
  P.push([W - dist, round ? B : Math.max(B, edgeY(dist) + 0.3)]);
  x = W - R.x - E * 0.6;
  const stop = L.x + E * 0.6;
  while (x - stop > 20) {
    x -= 22 + 26 * rnd();
    if (x - stop < 10) break;
    P.push([x, B + 1.4 * rnd()]);
  }
  const distL = L.x + E * 0.3;
  P.push([distL, round ? B : Math.max(B, edgeY(distL) + 0.3)]);
  // на скруглениях снег опускается вместе с кромкой (на карточках это только углы, на круглой кнопке — вся дуга)
  if (round) for (const p of P) if (p !== P[0] && p[0] !== W - R.x) p[1] += edge(p[0]);

  const ox = 4;
  const oy = Math.ceil(t * 1.05 + 4);
  const X = (v: number) => q(v + ox);
  const Y = (v: number) => q(v + oy);
  // замкнутая гладкая кривая (Catmull-Rom → Безье)
  const N = P.length;
  let d = `M${X(P[0][0])} ${Y(P[0][1])}`;
  for (let i = 0; i < N; i++) {
    const p0 = P[(i - 1 + N) % N], p1 = P[i], p2 = P[(i + 1) % N], p3 = P[(i + 2) % N];
    d += `C${X(p1[0] + (p2[0] - p0[0]) / 6)} ${Y(p1[1] + (p2[1] - p0[1]) / 6)} ${X(p2[0] - (p3[0] - p1[0]) / 6)} ${Y(p2[1] - (p3[1] - p1[1]) / 6)} ${X(p2[0])} ${Y(p2[1])}`;
  }
  const bottom = Math.max(L.y, R.y, B + 1.4);
  return { d: d + 'Z', width: Math.ceil(W + 2 * ox), height: Math.ceil(oy + bottom + 4), ox, oy };
}

/** Снег на аватарке — контур нарисован Юлей в Figma для аватарки 53 px (координаты от её левого верхнего угла) */
const AVATAR_SNOW =
  'M-2 11.5C-5 -0.83 4.01 -5 14.01 -5C22.01 -5 27.01 -7.23 31.01 -6C36.01 -4.77 38.51 -7.46 44.51 -5C50.01 -3.15 54.01 -2.76 54.11 4.76' +
  'C54.11 6.86 52.51 6.98 50.71 5.75C43.51 4.02 37.01 6.36 31.01 5.75C24.01 5.13 18.01 1.94 13.01 2.56C8.01 3.18 6.01 6.75 4.01 11.06' +
  'C2.01 15.38 -0.5 20.05 -0.5 14.5C-0.5 11.42 -2 15.2 -2 11.5Z';

export function avatarSnowPath(W: number): { d: string; width: number; height: number; ox: number; oy: number } {
  const s = W / 53;
  const ox = Math.ceil(6 * s) + 2;
  const oy = Math.ceil(8 * s) + 2;
  let i = 0;
  const d = AVATAR_SNOW.replace(/-?\d+(\.\d+)?/g, (n) => String(q(Number(n) * s + (i++ % 2 ? oy : ox))));
  return { d, width: Math.ceil(W + 2 * ox), height: Math.ceil(oy + 21 * s + 4), ox, oy };
}
