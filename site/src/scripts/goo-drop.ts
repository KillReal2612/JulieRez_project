// «Капля» Liquid Glass — переход индикатора между пунктами меню и вкладками (UI_SPEC §1, §3.6).
// Повторяет раскадровку из Figma «Раскадровка: Услуги → Кейсы» (2092:5674): 0 / 80 / 160 / 260 / 360 / 520 мс.
//   0 мс   покой — капсула под исходным пунктом;
//   80 мс  вытягивание — передний край уходит к цели, капсула сплющивается по высоте;
//   160 мс перетекание — две капли, между ними «перемычка» (талия ≈ 40 % высоты);
//   260 мс отрыв — перемычка истончается до нити, ведущая капля с перелётом (чуть больше и выше капсулы);
//   360 мс слияние — хвостовая капля «впитывается» в капсулу;
//   520 мс финиш — капсула под целевым пунктом.
// Форма — настоящий вектор (один замкнутый контур «гантель» с перемычкой), а не SVG-фильтр: у капли есть контур 1 px
// с градиентом как у стекла (белый → 8 % → 50 %), заливка --bg-indicator-glass (та же, что у статичной капсулы), тонкий тёмный волосок (чтобы контур читался на светлом баре)
// и мягкая тень — то же стекло, что у статичного индикатора (у него тот же волосок и тень).
// Перемычка строится как в макете: от конца верхней «полки» хвостовой капли S-кривой к талии и дальше к началу «полки» ведущей.

export interface GooRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Длина анимации в шкале раскадровки Figma, мс. В макете финиш на 520, но капля «влилась» уже к 440 — на этом кадре форма
 *  равна статичной капсуле, и анимация заканчивается (правка автора 2026-12-11: белая капсула должна появляться сразу после слияния). */
export const GOO_DURATION = 440;
/** Ускорение воспроизведения (правка автора 2026-12-11: «чуть ускорить»): 440 мс шкалы → ≈ 410 мс на экране */
const SPEEDUP = 1.08;

/** Опорные кадры. Колонки: t, хвост c, хвост w, хвост H, ведущая c, ведущая w, ведущая H, перемычка.
 *  c — доля пути ЦЕНТРА капли от центра исходного пункта к центру целевого (может выходить за 0…1 — перелёт);
 *  w — ширина капли в долях от «базовой» ширины капсулы; H — высота в долях высоты индикатора;
 *  перемычка — толщина талии в долях высоты (1 — слитно, 0 — оборвана). Числа сняты с кадров раскадровки (масштаб 1,5×). */
const KEYS: number[][] = [
  [0, 0, 1, 1, 0, 1, 1, 1],
  [80, 0.19, 1.83, 0.909, 0.19, 1.83, 0.909, 1],
  [160, 0.045, 0.74, 0.818, 0.72, 1.05, 0.955, 0.4],
  [260, 0.535, 0.75, 0.76, 0.99, 1.08, 1.02, 0.07],
  [360, 0.745, 0.38, 0.8, 1.014, 0.97, 1, 0],
  [440, 1, 1, 1, 1, 1, 1, 1],
];

/** Сжатие широких пунктов на время полёта (0 — полная ширина, 1 — каплевидная): вкладки шире пункта меню в 3 раза,
 *  поэтому в пути капсула собирается в каплю размера как в макете и снова растекается у цели. */
const SQUEEZE: number[][] = [
  [0, 0],
  [80, 0.6],
  [160, 1],
  [300, 1],
  [440, 0],
];
/** Ширина капли меню в макете (123 / 1,5 ≈ 82 px) с запасом на перелёт */
const LOBE_REF = 90;

/** Кубический Эрмит по таблице (касательные Катмулла–Рома, в крайних точках 0 — старт и финиш в покое) */
function sample(table: number[][], col: number, t: number): number {
  const n = table.length;
  if (t <= table[0][0]) return table[0][col];
  if (t >= table[n - 1][0]) return table[n - 1][col];
  let i = 0;
  while (i < n - 2 && t > table[i + 1][0]) i++;
  const [t0, t1] = [table[i][0], table[i + 1][0]];
  const [p0, p1] = [table[i][col], table[i + 1][col]];
  const slope = (a: number, b: number) => (table[b][col] - table[a][col]) / (table[b][0] - table[a][0]);
  const m0 = i === 0 ? 0 : slope(i - 1, i + 1);
  const m1 = i + 1 === n - 1 ? 0 : slope(i, i + 2);
  const h = t1 - t0;
  const s = (t - t0) / h;
  const s2 = s * s;
  const s3 = s2 * s;
  return (2 * s3 - 3 * s2 + 1) * p0 + (s3 - 2 * s2 + s) * h * m0 + (-2 * s3 + 3 * s2) * p1 + (s3 - s2) * h * m1;
}

interface Pill {
  l: number;
  r: number;
  cy: number;
  h: number;
}

const f = (n: number) => Math.round(n * 100) / 100;
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const smooth = (e0: number, e1: number, x: number) => {
  const k = clamp01((x - e0) / (e1 - e0));
  return k * k * (3 - 2 * k);
};

/** Капсула (края внутрь на полпикселя — обводка 1 px по центру контура совпадает со статичным индикатором) */
function pillPath(p: Pill): string {
  const rx = Math.min(p.h / 2, (p.r - p.l) / 2);
  const ry = p.h / 2;
  const top = p.cy - ry;
  const bot = p.cy + ry;
  return `M${f(p.l + rx)} ${f(top)}H${f(p.r - rx)}A${f(rx)} ${f(ry)} 0 0 1 ${f(p.r - rx)} ${f(bot)}H${f(p.l + rx)}A${f(rx)} ${f(ry)} 0 0 1 ${f(p.l + rx)} ${f(top)}Z`;
}

/**
 * Контур «гантели»: хвостовая капля t слева, ведущая l справа, между ними перемычка с талией neck (0…1 от высоты).
 * Верх/низ перемычки — S-кривые между концом «полки» хвоста (t.r − rx) и началом «полки» ведущей (l.l + rx).
 */
function dumbbellPath(t: Pill, l: Pill, neck: number): string {
  const rxT = Math.min(t.h / 2, (t.r - t.l) / 2);
  const ryT = t.h / 2;
  const rxL = Math.min(l.h / 2, (l.r - l.l) / 2);
  const ryL = l.h / 2;
  const T1 = t.cy - ryT;
  const B1 = t.cy + ryT;
  const T2 = l.cy - ryL;
  const B2 = l.cy + ryL;
  let a = t.r - rxT;
  let b = l.l + rxL;
  if (a > b) a = b = (a + b) / 2; // капли перекрылись — перемычки нет, остаётся плавный «клин»
  const xm = (a + b) / 2;
  const cyM = (t.cy + l.cy) / 2;
  const wh = (neck * (t.h + l.h)) / 4;
  const Tw = cyM - wh;
  const Bw = cyM + wh;
  const d1 = (xm - a) / 2;
  const d2 = (b - xm) / 2;
  const x0 = t.l + rxT;
  const x3 = l.r - rxL;
  return [
    `M${f(x0)} ${f(T1)}L${f(a)} ${f(T1)}`,
    `C${f(a + d1)} ${f(T1)} ${f(xm - d1)} ${f(Tw)} ${f(xm)} ${f(Tw)}`,
    `C${f(xm + d2)} ${f(Tw)} ${f(b - d2)} ${f(T2)} ${f(b)} ${f(T2)}`,
    `L${f(x3)} ${f(T2)}A${f(rxL)} ${f(ryL)} 0 0 1 ${f(x3)} ${f(B2)}L${f(b)} ${f(B2)}`,
    `C${f(b - d2)} ${f(B2)} ${f(xm + d2)} ${f(Bw)} ${f(xm)} ${f(Bw)}`,
    `C${f(xm - d1)} ${f(Bw)} ${f(a + d1)} ${f(B1)} ${f(a)} ${f(B1)}`,
    `L${f(x0)} ${f(B1)}A${f(rxT)} ${f(ryT)} 0 0 1 ${f(x0)} ${f(T1)}Z`,
  ].join('');
}

/** Контуры капли в момент t (мс): одна фигура (капли слиты или соединены перемычкой) или две отдельные капли */
export function gooFrame(from: GooRect, to: GooRect, t: number): string[] {
  const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
  const tt = clamp01(t / GOO_DURATION);
  const at = (c: number) => sample(KEYS, c, t);
  const h0 = lerp(from.h, to.h, tt) - 1;
  const cxFrom = from.x + from.w / 2;
  const cxTo = to.x + to.w / 2;
  const cyFrom = from.y + from.h / 2;
  const cyTo = to.y + to.h / 2;
  const baseW = lerp(from.w, to.w, tt);
  const K = Math.min(1, LOBE_REF / ((from.w + to.w) / 2));
  const squeeze = 1 - (1 - K) * clamp01(sample(SQUEEZE, 1, t));
  const cy = lerp(cyFrom, cyTo, clamp01(at(4)));
  const lobe = (c: number, w: number, h: number): Pill => {
    const cx = lerp(cxFrom, cxTo, c);
    const half = Math.max(h0 * h * 0.5, (baseW * w * squeeze) / 2);
    return { l: cx - half + 0.5, r: cx + half - 0.5, cy, h: Math.max(2, h0 * h) };
  };
  const tail = lobe(at(1), at(2), at(3));
  const lead = lobe(at(4), at(5), at(6));

  const gap = lead.l - tail.r;
  const neck = Math.max(clamp01(at(7)), 1 - smooth(0, 14, gap)); // сближаясь, капли срастаются
  if (neck < 0.03 && gap > 0) return [pillPath(tail), pillPath(lead)];
  return [dumbbellPath(tail, lead, neck)];
}

let uid = 0;
const NS = 'http://www.w3.org/2000/svg';

export interface GooPlayback {
  finished: Promise<void>;
  cancel: () => void;
}

/**
 * Проиграть каплю внутри host (position: relative; координаты from/to — от внутреннего края host, как offsetLeft/offsetTop).
 * Слой лежит под подписями (z-index 0). seek — показать неподвижный кадр t мс (для проверки по макету).
 */
export function playGooDrop(host: HTMLElement, from: GooRect, to: GooRect, opts: { seek?: number } = {}): GooPlayback {
  const id = `goo-rim-${++uid}`;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'goo-drop');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.cssText =
    'position:absolute;left:0;top:0;width:100%;height:100%;overflow:visible;pointer-events:none;z-index:0;' +
    'filter:drop-shadow(0 0 .5px rgb(0 0 0 / .18)) drop-shadow(0 5px 18px rgb(0 0 0 / .05))';

  // стекло как у индикатора: блик по контуру — вертикальный градиент по высоте капсулы (--glass-rim)
  const y1 = Math.min(from.y, to.y);
  const y2 = Math.max(from.y + from.h, to.y + to.h);
  svg.innerHTML =
    `<defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="${y1}" x2="0" y2="${y2}">` +
    `<stop offset="0" stop-color="#fff"/><stop offset=".5" stop-color="#fff" stop-opacity=".08"/><stop offset="1" stop-color="#fff" stop-opacity=".5"/>` +
    `</linearGradient></defs>`;
  const paths = [0, 1].map(() => {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('stroke', `url(#${id})`);
    p.setAttribute('stroke-width', '1');
    // заливка — общий токен индикатора (styles/glass.css): та же у статичной капсулы, поэтому замена в конце анимации незаметна
    p.style.fill = 'var(--bg-indicator-glass)';
    svg.append(p);
    return p;
  });
  host.append(svg);

  const draw = (t: number) => {
    const d = gooFrame(from, to, t);
    paths[0].setAttribute('d', d[0]);
    paths[1].setAttribute('d', d[1] ?? '');
    paths[1].style.display = d[1] ? '' : 'none';
  };

  let raf = 0;
  let done: () => void = () => {};
  const finished = new Promise<void>((res) => (done = res));
  const cancel = () => {
    cancelAnimationFrame(raf);
    svg.remove();
    done();
  };

  if (opts.seek !== undefined) {
    draw(opts.seek);
    return { finished, cancel };
  }

  const start = performance.now();
  const tick = (now: number) => {
    const t = Math.min(GOO_DURATION, (now - start) * SPEEDUP);
    draw(t);
    if (t < GOO_DURATION) raf = requestAnimationFrame(tick);
    else cancel();
  };
  draw(0);
  raf = requestAnimationFrame(tick);
  return { finished, cancel };
}
