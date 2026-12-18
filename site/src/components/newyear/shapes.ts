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

/**
 * Снежная шапка шириной w и толщиной t: мягкие бугры сверху (Catmull-Rom) и капли снизу.
 * Нижняя кромка — y = base; капли свисают ниже неё.
 */
export function capPath(w: number, t: number, drips: number, rnd: () => number): { d: string; base: number; height: number } {
  const n = Math.max(3, Math.round(w / (t * 2.6)));
  let pts: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const edge = i === 0 || i === n;
    const nearEdge = i === 1 || i === n - 1;
    pts.push([(w * i) / n, edge ? t * 0.95 : t * 0.42 * rnd() + (nearEdge ? t * 0.3 : 0)]);
  }
  const min = Math.min(...pts.map((p) => p[1]));
  pts = pts.map(([x, y]) => [x, y - min]);
  const base = t - min;
  let d = `M0 ${q(base)}L0 ${q(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n, i + 2)];
    d += `C${q(p1[0] + (p2[0] - p0[0]) / 6)} ${q(p1[1] + (p2[1] - p0[1]) / 6)} ${q(p2[0] - (p3[0] - p1[0]) / 6)} ${q(p2[1] - (p3[1] - p1[1]) / 6)} ${q(p2[0])} ${q(p2[1])}`;
  }
  d += `L${q(w)} ${q(base)}`;
  const xs: number[] = [];
  for (let k = 0; k < drips; k++) xs.push(w * (0.12 + 0.76 * rnd()));
  xs.sort((a, b) => b - a);
  let last = w;
  let depth = 0;
  for (const cx of xs) {
    const dw = Math.max(5, t * 0.5) * (0.8 + 0.5 * rnd());
    const dd = t * (0.35 + 0.7 * rnd());
    if (cx + dw / 2 > last - 3) continue;
    d += `L${q(cx + dw / 2)} ${q(base)}C${q(cx + dw / 2)} ${q(base + dd * 1.3)} ${q(cx - dw / 2)} ${q(base + dd * 1.3)} ${q(cx - dw / 2)} ${q(base)}`;
    last = cx - dw / 2;
    depth = Math.max(depth, dd);
  }
  return { d: `${d}L0 ${q(base)}Z`, base, height: base + depth + 2 };
}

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
 * Пышный сугроб для аватарки: мягкий холм, по бокам огибает скруглённые углы, снизу две капли.
 * Нижняя кромка снега — y = base … base + 3 (чуть заходит на фото).
 */
export function moundPath(w: number, t: number, rnd: () => number): { d: string; base: number; height: number } {
  const xs = [0, 0.12, 0.3, 0.5, 0.7, 0.88, 1];
  const ys = [0.82, 0.32, 0.1, 0, 0.12, 0.3, 0.82];
  const pts = xs.map((x, i): [number, number] => [w * x, t * ys[i] + (i > 0 && i < 6 ? t * 0.12 * (rnd() - 0.5) : 0)]);
  const base = t;
  const b = base + 3;
  let d = `M${q(pts[0][0])} ${q(pts[0][1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    d += `C${q(p1[0] + (p2[0] - p0[0]) / 6)} ${q(p1[1] + (p2[1] - p0[1]) / 6)} ${q(p2[0] - (p3[0] - p1[0]) / 6)} ${q(p2[1] - (p3[1] - p1[1]) / 6)} ${q(p2[0])} ${q(p2[1])}`;
  }
  // правый бок огибает угол аватарки
  d += `C${q(w + 1.5)} ${q(t * 0.98)} ${q(w - 0.5)} ${q(b)} ${q(w - 6)} ${q(b)}`;
  // нижняя кромка с двумя каплями
  const drops: [number, number, number][] = [
    [w * (0.6 + 0.1 * rnd()), Math.max(5, t * 0.36), t * 0.5],
    [w * (0.26 + 0.08 * rnd()), Math.max(4, t * 0.28), t * 0.32],
  ];
  for (const [cx, dw, dd] of drops) {
    d += `L${q(cx + dw / 2)} ${q(b)}C${q(cx + dw / 2)} ${q(b + dd * 1.3)} ${q(cx - dw / 2)} ${q(b + dd * 1.3)} ${q(cx - dw / 2)} ${q(b)}`;
  }
  d += `L6 ${q(b)}C0.5 ${q(b)} -1.5 ${q(t * 0.98)} ${q(pts[0][0])} ${q(pts[0][1])}Z`;
  return { d, base, height: b + t * 0.5 * 1.3 + 2 };
}
