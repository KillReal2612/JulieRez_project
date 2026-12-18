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
 * Сугроб, который свисает с угла (правка Юли 2026-12-19: «чтобы сугробики свисали, без острых капель»).
 * Сверху — пышный холм, нижняя кромка — мягкие волны; с одного угла снег стекает по боковой грани
 * округлыми комьями на глубину D. side: 'left' | 'right' — какой угол, 'none' — без свеса (маленькие круглые элементы).
 * Координаты элемента: (0, 0) — его левый верхний угол; в SVG они сдвинуты на (ox, oy).
 */
export function drapePath(
  W: number,
  t: number,
  side: 'left' | 'right' | 'none',
  D: number,
  radius: number,
  rnd: () => number,
): { d: string; width: number; height: number; ox: number; oy: number } {
  const drape = side !== 'none';
  const o = 3; // снег чуть шире грани
  const inset = Math.max(4, radius * 0.35);
  const sw = t * 1.25; // ширина свеса
  const b = t * 0.12; // нижняя кромка снега на верхней грани
  const ox = Math.ceil(o + t * 0.5 + 4);
  const oy = Math.ceil(t * 1.2 + 3);
  const X = (x: number) => q((side === 'right' ? W - x : x) + ox);
  const Y = (y: number) => q(y + oy);
  const P = (x: number, y: number) => `${X(x)} ${Y(y)}`;
  /** Гладкая кривая (Catmull-Rom → Безье) через точки, без начального M */
  const smooth = (pts: [number, number][]) => {
    let out = '';
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
      out += `C${P(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)} ${P(p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)} ${P(p2[0], p2[1])}`;
    }
    return out;
  };

  // верх — пышный холм
  const xStart = drape ? -o : inset;
  const xEnd = W - inset;
  const n = Math.max(3, Math.round((xEnd - xStart) / (t * 2.4)));
  const top: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const x = xStart + ((xEnd - xStart) * i) / n;
    let y = -t * (0.66 + 0.34 * rnd());
    if (i === 0) y = drape ? -t * 0.6 : -t * 0.3;
    else if (i === n) y = -t * 0.3;
    else if (i === 1 && drape) y = -t * (0.95 + 0.2 * rnd()); // у угла снега больше
    top.push([x, y]);
  }
  let d = `M${P(top[0][0], top[0][1])}` + smooth(top);
  // округлый конец без свеса
  const endX = xEnd - t * 0.2;
  d += `C${P(xEnd + t * 0.34, -t * 0.22)} ${P(xEnd + t * 0.2, b + t * 0.2)} ${P(endX, b + t * 0.16)}`;
  // нижняя кромка — плавная волна (без зубцов): поочерёдно мягкий наплыв вниз и едва заметная впадина
  const stopX = drape ? sw : xStart + t * 0.2;
  const wave: [number, number][] = [[endX, b + t * 0.16]];
  let x = endX;
  let down = false;
  while (x - stopX > t * 0.9) {
    x -= t * (0.8 + 0.5 * rnd());
    wave.push([x, down ? b + t * (0.2 + 0.16 * rnd()) : b + t * 0.02]);
    down = !down;
  }
  wave.push([stopX, b + t * 0.1]);
  d += smooth(wave);
  if (drape) {
    // свес по боковой грани: выпуклый внутренний край и два крупных круглых кома внизу
    d += `C${P(sw + t * 0.38, b + (D - b) * 0.28)} ${P(sw + t * 0.12, D * 0.66)} ${P(sw * 0.9, D - t * 0.45)}`;
    d += `C${P(sw * 0.98, D + t * 0.28)} ${P(sw * 0.36, D + t * 0.34)} ${P(sw * 0.32, D - t * 0.08)}`;
    d += `C${P(sw * 0.24, D + t * 0.1)} ${P(-o - 1, D - t * 0.12)} ${P(-o - 1, D - t * 0.55)}`;
    d += `C${P(-o - 3.5, D * 0.5)} ${P(-o - 3, top[0][1] + t * 0.3)} ${P(top[0][0], top[0][1])}Z`;
  } else {
    d += `C${P(xStart - t * 0.2, b + t * 0.18)} ${P(xStart - t * 0.34, -t * 0.22)} ${P(top[0][0], top[0][1])}Z`;
  }
  const bottom = Math.max(drape ? D + t * 0.4 : 0, b + t * 0.45);
  return { d, width: Math.ceil(W + 2 * ox), height: Math.ceil(oy + bottom + 3), ox, oy };
}
