// Новогоднее настроение (концепт Figma 2515:27711): снежные шапки на карточках, гирлянда вокруг шапки сайта, снегопад
// и кнопка справа снизу. Сезон — 1 декабря … 14 января по дате посетителя, каждый год сам по себе (без админки и пересборки).
// html[data-ny-season] — сезон (видна кнопка), html[data-ny] — украшения включены. Ранняя установка — инлайн-скрипт
// в NewYear.astro, до первой отрисовки. Выбор посетителя — localStorage `jr.ny` (on/off).
// Всё рисуется кодом (SVG + CSS), картинок нет; слой выключается целиком, страница остаётся прежней.

import { capPath, seeded } from './shapes';

const PREF_KEY = 'jr.ny';
const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const desktop = matchMedia('(min-width: 1024px)');
const SVG = 'http://www.w3.org/2000/svg';

const season = root.hasAttribute('data-ny-season');
let snow: HTMLElement | null = null;

function svgEl<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

/** Пересчёт не чаще раза за кадр */
function frame(fn: () => void): () => void {
  let queued = false;
  return () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      fn();
    });
  };
}

// ─────────────────────────── Снежные шапки ───────────────────────────
// Один слой поверх страницы (absolute): шапки не обрезаются у карточек с overflow: hidden и не меняют их вёрстку.
// Позиции — по getBoundingClientRect, пересчёт при изменении размеров.
// Сугробы копятся, пока идёт снег: в начале визита — тонкий слой, за ~1,5 минуты вырастают до полной высоты
// (прогресс — sessionStorage, переход между страницами не сбрасывает). Шапку можно стряхнуть: клик / тап по снегу
// или быстрый взмах мышью сквозь него, на Android — встряхнуть телефон. Стряхнутая шапка копится заново.

type CapTarget = { selector: string; t: number; drips: number };
const CAP_TARGETS: CapTarget[] = [
  { selector: '.author-badge', t: 15, drips: 2 },
  { selector: '.hero__photo', t: 22, drips: 4 },
  { selector: '.hero__glass--a', t: 15, drips: 2 },
  { selector: '.hero__glass--b', t: 14, drips: 2 },
  { selector: '[data-key-case]', t: 17, drips: 3 },
  { selector: '.stats__photo', t: 18, drips: 3 },
  { selector: '.stats__panel', t: 20, drips: 5 },
  { selector: '.pains__panel', t: 22, drips: 7 },
  { selector: '.pains__photo', t: 16, drips: 2 },
  { selector: '.contact__photo', t: 20, drips: 4 },
  { selector: '.contact__card', t: 20, drips: 4 },
  { selector: '.footer__card', t: 20, drips: 6 },
];

const DRIFT_KEY = 'jr.ny.drift';
const DRIFT_MIN = 0.16; // с чего начинается сугроб
const DRIFT_FULL_S = 90; // за сколько секунд снегопада вырастает полностью
const DRIFT_TICK_MS = 1500;
const SHAKEN = 0.04;

type Cap = { el: Element; svg: SVGSVGElement; snow: SVGGElement | null; key: string; seed: number; t: number; drips: number; k: number; w: number; busy: boolean };
let capsLayer: HTMLElement | null = null;
let caps: Cap[] = [];
let capsObserver: ResizeObserver | null = null;
let driftTimer = 0;

/** Общий прогресс накопления (0…1) — для шапок, которые ещё не стряхивали */
let drift = (() => {
  if (reduced.matches) return 1;
  try {
    const v = Number(sessionStorage.getItem(DRIFT_KEY));
    return v >= DRIFT_MIN && v <= 1 ? v : DRIFT_MIN;
  } catch {
    return DRIFT_MIN;
  }
})();

function capTargets(): { el: Element; t: number; drips: number }[] {
  const out: { el: Element; t: number; drips: number }[] = [];
  for (const { selector, t, drips } of CAP_TARGETS) {
    for (const el of document.querySelectorAll(selector)) {
      if (el.closest('dialog')) continue;
      // в прокручиваемой карусели (кейсы на телефоне) карточки уезжают за край — там шапки не ставим
      const track = el.closest<HTMLElement>('[data-carousel-track]');
      if (track && track.scrollWidth > track.clientWidth + 1) continue;
      out.push({ el, t, drips });
    }
  }
  return out;
}

function setDepth(cap: Cap, k: number) {
  cap.k = k;
  cap.snow?.style.setProperty('--k', k.toFixed(3));
}

function layoutCaps() {
  if (!capsLayer) return;
  const scale = desktop.matches ? 1 : 0.8;
  const wanted = capTargets();
  // пересоздаём список, если набор элементов поменялся (смена ширины, карусель стала прокручиваемой)
  const same = wanted.length === caps.length && wanted.every((w, i) => caps[i].el === w.el);
  if (!same) {
    for (const c of caps) c.svg.remove();
    capsObserver?.disconnect();
    capsObserver?.observe(document.body);
    caps = wanted.map((w, i) => {
      const svg = svgEl('svg', { class: 'ny-cap', 'aria-hidden': 'true', focusable: 'false' });
      capsLayer!.append(svg);
      capsObserver?.observe(w.el);
      return { el: w.el, svg, snow: null, key: '', seed: 7 + i * 131, t: w.t, drips: w.drips, k: drift, w: 0, busy: false };
    });
  }
  for (const cap of caps) {
    const r = cap.el.getBoundingClientRect();
    if (r.width < 40 || r.height < 20) {
      cap.svg.style.display = 'none';
      continue;
    }
    cap.svg.style.display = '';
    const radius = parseFloat(getComputedStyle(cap.el).borderTopLeftRadius) || 0;
    const inset = Math.max(6, radius * 0.5);
    const w = Math.round(r.width - 2 * inset + 8);
    const t = Math.round(cap.t * scale);
    const key = `${w}:${t}`;
    if (cap.key !== key) {
      const shape = capPath(w, t, cap.drips, seeded(cap.seed));
      const h = Math.ceil(shape.height);
      cap.svg.setAttribute('width', String(w));
      cap.svg.setAttribute('height', String(h));
      cap.svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
      // сугроб растёт от кромки карточки: scaleY вокруг нижней линии снега
      cap.svg.innerHTML = `<g class="ny-cap__snow" style="transform-origin:0 ${shape.base.toFixed(1)}px"><path d="${shape.d}" fill="url(#ny-snow)"/></g>`;
      cap.snow = cap.svg.querySelector('g');
      cap.svg.dataset.base = String(shape.base);
      cap.key = key;
      cap.w = w;
      setDepth(cap, cap.k);
    }
    const base = Number(cap.svg.dataset.base);
    cap.svg.style.transform = `translate(${Math.round(r.left + scrollX + inset - 4)}px, ${Math.round(r.top + scrollY + 1 - base)}px)`;
  }
}

const scheduleCaps = frame(layoutCaps);

/** Снег идёт — сугробы подрастают. Без снегопада (reduced-motion, экономия трафика) шапки сразу полные. */
function tickDrift() {
  if (document.hidden) return;
  if (!snow) {
    if (reduced.matches || snowDisabled()) for (const cap of caps) if (!cap.busy && cap.k < 1) setDepth(cap, 1);
    return;
  }
  const step = ((1 - DRIFT_MIN) * DRIFT_TICK_MS) / 1000 / DRIFT_FULL_S;
  drift = Math.min(1, drift + step);
  try {
    sessionStorage.setItem(DRIFT_KEY, drift.toFixed(3));
  } catch {
    /* только на эту страницу */
  }
  for (const cap of caps) if (!cap.busy && cap.k < 1) setDepth(cap, Math.min(1, cap.k + step));
}

/** Стряхнуть шапку: комочки снега осыпаются вниз, сама шапка тает до тонкого слоя и копится заново */
function shake(cap: Cap) {
  if (cap.busy || cap.k < 0.12 || !capsLayer) return;
  cap.busy = true;
  const r = cap.svg.getBoundingClientRect();
  const left = r.left + scrollX;
  const top = r.top + scrollY;
  const base = Number(cap.svg.dataset.base);
  if (!reduced.matches) {
    const n = Math.max(8, Math.min(42, Math.round((cap.w / 12) * cap.k)));
    for (let i = 0; i < n; i++) {
      const p = document.createElement('i');
      p.className = 'ny-crumb';
      const size = 3 + Math.random() * 6 * Math.max(0.5, cap.k);
      const x = left + Math.random() * r.width;
      const y = top + base * (1 - cap.k * (0.3 + Math.random() * 0.6));
      p.style.cssText = `width:${size.toFixed(1)}px;height:${size.toFixed(1)}px;transform:translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
      capsLayer.append(p);
      const dx = (Math.random() - 0.5) * 70;
      const dy = 70 + Math.random() * 130;
      p.animate(
        [
          { transform: `translate(${x}px,${y}px) scale(1)`, opacity: 1 },
          { transform: `translate(${x + dx * 0.4}px,${y - 6 - Math.random() * 14}px) scale(1)`, opacity: 1, offset: 0.18 },
          { transform: `translate(${x + dx}px,${y + dy}px) scale(.6)`, opacity: 0 },
        ],
        { duration: 650 + Math.random() * 550, easing: 'cubic-bezier(.45,0,.85,.5)', delay: Math.random() * 90 },
      ).finished.then(() => p.remove(), () => p.remove());
    }
    const k = cap.k.toFixed(3);
    cap.snow?.animate(
      [`scaleY(${k}) rotate(0)`, `scaleY(${k}) rotate(-.8deg)`, `scaleY(${k}) rotate(.8deg)`, `scaleY(${k}) rotate(0)`].map((transform) => ({ transform })),
      { duration: 160, easing: 'ease-in-out' },
    );
  }
  setTimeout(() => {
    // стряхнули — шапка быстро «проседает», дальше снова копится с обычной скоростью
    cap.snow?.classList.add('is-shaken');
    setDepth(cap, SHAKEN);
    setTimeout(() => {
      cap.snow?.classList.remove('is-shaken');
      cap.busy = false;
    }, 360);
  }, reduced.matches ? 0 : 120);
}

// быстрый взмах мышью сквозь снег — по скорости курсора
let lastMove = { x: 0, y: 0, t: 0, v: 0 };
function trackPointer(e: PointerEvent) {
  const dt = e.timeStamp - lastMove.t;
  if (dt > 0) lastMove = { x: e.clientX, y: e.clientY, t: e.timeStamp, v: Math.hypot(e.clientX - lastMove.x, e.clientY - lastMove.y) / dt };
}
function capFromEvent(e: Event): Cap | undefined {
  const svg = (e.target as Element | null)?.closest?.('.ny-cap');
  return svg ? caps.find((c) => c.svg === svg) : undefined;
}
function onCapOver(e: PointerEvent) {
  if (e.pointerType !== 'mouse' || lastMove.v < 0.9) return;
  const cap = capFromEvent(e);
  if (cap) shake(cap);
}
function onCapClick(e: MouseEvent) {
  const cap = capFromEvent(e);
  if (cap) shake(cap);
}

// встряхнуть телефон (Android и другие браузеры без запроса разрешения; на iOS датчик требует разрешения — не спрашиваем)
let lastJolt = 0;
function onMotion(e: DeviceMotionEvent) {
  const a = e.accelerationIncludingGravity;
  if (!a || a.x == null || a.y == null || a.z == null) return;
  const force = Math.hypot(a.x, a.y, a.z);
  if (force < 24 || e.timeStamp - lastJolt < 1200) return;
  lastJolt = e.timeStamp;
  for (const cap of caps) {
    const r = cap.svg.getBoundingClientRect();
    if (r.bottom > 0 && r.top < innerHeight) shake(cap);
  }
}

function createCaps() {
  if (capsLayer) return;
  capsLayer = document.createElement('div');
  capsLayer.className = 'ny-caps';
  capsLayer.setAttribute('aria-hidden', 'true');
  // общий градиент снега для всех шапок
  capsLayer.innerHTML =
    '<svg width="0" height="0" style="position:absolute"><defs><linearGradient id="ny-snow" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0" stop-color="#fff"/><stop offset=".4" stop-color="#fcfdff"/><stop offset="1" stop-color="#dce5ef"/>' +
    '</linearGradient></defs></svg>';
  document.body.append(capsLayer);
  capsObserver = new ResizeObserver(scheduleCaps);
  capsObserver.observe(document.body);
  layoutCaps();
  capsLayer.addEventListener('pointerover', onCapOver);
  capsLayer.addEventListener('click', onCapClick);
  addEventListener('pointermove', trackPointer, { passive: true });
  if (typeof DeviceMotionEvent !== 'undefined' && !('requestPermission' in DeviceMotionEvent)) addEventListener('devicemotion', onMotion);
  driftTimer = window.setInterval(tickDrift, DRIFT_TICK_MS);
}

function removeCaps() {
  clearInterval(driftTimer);
  removeEventListener('pointermove', trackPointer);
  removeEventListener('devicemotion', onMotion);
  capsObserver?.disconnect();
  capsObserver = null;
  capsLayer?.remove();
  capsLayer = null;
  caps = [];
}

// ─────────────────────────── Гирлянда вокруг шапки ───────────────────────────
// Провод с тёплыми лампочками обвивает стеклянный бар: виток выходит из-за верхней кромки, идёт по стеклу наискосок
// и уходит за нижнюю. Витки — только в промежутках между логотипом и пунктами меню, текст не перекрывают.
// Ореолы мерцают двумя слоями в противофазе (только opacity — анимация на композиторе).

type Garland = { host: HTMLElement; wrap: HTMLElement; hat: HTMLElement; ro: ResizeObserver };
const garlands: Garland[] = [];

function freeIntervals(from: number, to: number, blocks: [number, number][]): [number, number][] {
  const sorted = blocks.filter(([a, b]) => b > from && a < to).sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  let x = from;
  for (const [a, b] of sorted) {
    if (a > x) out.push([x, a]);
    x = Math.max(x, b);
  }
  if (to > x) out.push([x, to]);
  return out;
}

function drawGarland(g: Garland) {
  const { host, wrap } = g;
  // свои id градиентов у каждой гирлянды: десктопная шапка на телефоне скрыта (display: none), а градиент
  // из скрытого поддерева браузер не рисует
  const id = (name: string) => `ny-${name}-${garlands.indexOf(g)}`;
  const box = host.getBoundingClientRect();
  if (!box.width) return;
  const mobile = host.classList.contains('mh');
  const H = box.height;
  const rel = (el: Element | null, pad: number): [number, number] | null => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return r.width ? [r.left - box.left - pad, r.right - box.left + pad] : null;
  };
  let intervals: [number, number][];
  if (mobile) {
    const logo = rel(host.querySelector('.mh__logo'), 0);
    const burger = rel(host.querySelector('.burger'), 0);
    intervals = [[(logo?.[1] ?? 56) + 16, (burger?.[0] ?? box.width - 50) - 14]];
  } else {
    const blocks = [...host.querySelectorAll('.hd__logo, .nav__label')].map((el) => rel(el, 3)).filter((b): b is [number, number] => !!b);
    intervals = freeIntervals(20, box.width - 22, blocks);
  }

  const step = mobile ? 92 : 118;
  const xs: [number, number][] = []; // [x, D]
  for (const [a, b] of intervals) {
    const L = b - a;
    if (L < 24) continue;
    if (L < 34 + step) {
      const D = Math.min(34, L - 6);
      xs.push([a + (L - D) / 2, D]);
      continue;
    }
    const n = Math.floor((L - 34) / step) + 1;
    const used = 34 + (n - 1) * step;
    for (let i = 0; i < n; i++) xs.push([a + (L - used) / 2 + i * step, 34]);
  }

  const W = Math.ceil(box.width);
  const top = 26; // запас сверху и снизу под ореолы
  const vb = `0 ${-top} ${W} ${H + top * 2}`;
  const make = (cls: string) => svgEl('svg', { class: cls, viewBox: vb, width: W, height: H + top * 2, 'aria-hidden': 'true', focusable: 'false' });
  const wires = make('ny-garland__wire');
  const halosA = make('ny-garland__halo ny-garland__halo--a');
  const halosB = make('ny-garland__halo ny-garland__halo--b');
  const defs = svgEl('defs');
  defs.innerHTML =
    `<linearGradient id="${id('wire')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a5a5a" stop-opacity=".8"/><stop offset="1" stop-color="#2f2f2f" stop-opacity=".8"/></linearGradient>` +
    `<radialGradient id="${id('halo')}"><stop offset="0" stop-color="#ffefc4" stop-opacity=".95"/><stop offset=".4" stop-color="#fff3d2" stop-opacity=".45"/><stop offset="1" stop-color="#fff3d2" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="${id('glow')}"><stop offset="0" stop-color="#fff"/><stop offset=".5" stop-color="#fff" stop-opacity=".7"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>`;
  wires.append(defs);

  const bez = (p0: number, p1: number, p2: number, p3: number, t: number) =>
    (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * p1 + 3 * (1 - t) * t * t * p2 + t ** 3 * p3;
  let bulb = 0;
  for (const [x, D] of xs) {
    const y0 = -2, y1 = H + 2, h = y1 - y0;
    const d =
      `M${x - 18} 0C${x - 12} -7 ${x - 4} -8 ${x} ${y0}` +
      `C${x + D * 0.2} ${y0 + h * 0.376} ${x + D * 0.8} ${y0 + h * 0.564} ${x + D} ${y1}` +
      `C${x + D + 4} ${y1 + 7} ${x + D + 12} ${y1 + 8} ${x + D + 18} ${y1 + 2}`;
    wires.append(svgEl('path', { d, fill: 'none', stroke: `url(#${id('wire')})`, 'stroke-width': 1.2, 'stroke-linecap': 'round' }));
    const pts: [number, number][] = [0.24, 0.64].map((t) => [
      bez(x, x + D * 0.2, x + D * 0.8, x + D, t),
      bez(y0, y0 + h * 0.376, y0 + h * 0.564, y1, t),
    ]);
    pts.push([x + D + 9, y1 + 6]);
    for (const [bx, by] of pts) {
      const layer = bulb++ % 2 ? halosB : halosA;
      layer.append(svgEl('circle', { cx: bx, cy: by, r: 24, fill: `url(#${id('halo')})` }));
      wires.append(svgEl('circle', { cx: bx, cy: by, r: 10, fill: `url(#${id('glow')})` }));
      wires.append(svgEl('circle', { cx: bx, cy: by, r: 3.8, fill: '#fffdf6', stroke: 'rgb(150 120 60 / .3)', 'stroke-width': 0.6 }));
    }
  }
  wrap.replaceChildren(halosA, halosB, wires);
  wrap.style.top = `${-top}px`;

  // новогодняя шапка — наискось на левом верхнем углу аватарки
  const avatar = host.querySelector(mobile ? '.mh__logo' : '.hd__logo')?.getBoundingClientRect();
  if (avatar?.width) {
    const size = avatar.width * 1.12;
    g.hat.style.width = `${size.toFixed(1)}px`;
    g.hat.style.left = `${(avatar.left - box.left - avatar.width * 0.32).toFixed(1)}px`;
    g.hat.style.top = `${(avatar.top - box.top - avatar.width * 0.5).toFixed(1)}px`;
  }
}

/** Чёрный бархатный колпак с белой опушкой и помпоном */
function hatSvg(n: number): string {
  const id = (name: string) => `ny-hat-${name}-${n}`;
  return (
    `<svg viewBox="0 0 64 56" aria-hidden="true" focusable="false"><defs>` +
    `<linearGradient id="${id('velvet')}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4b4b4d"/><stop offset=".45" stop-color="#1b1b1c"/><stop offset="1" stop-color="#050505"/></linearGradient>` +
    `<linearGradient id="${id('fur')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".55" stop-color="#f7f9fb"/><stop offset="1" stop-color="#d9e1ea"/></linearGradient>` +
    `<radialGradient id="${id('pom')}" cx=".38" cy=".35" r=".7"><stop offset="0" stop-color="#fff"/><stop offset=".6" stop-color="#f4f7fa"/><stop offset="1" stop-color="#cfd8e2"/></radialGradient>` +
    `</defs>` +
    `<path d="M10 41C12 28 18 14 30 9C40 5 52 8 58 18C60 22 60 26 58 29C55 22 49 18 44 19C48 26 50 33 52 41Z" fill="url(#${id('velvet')})"/>` +
    `<path d="M14 36C16 25 21 15 30 11" fill="none" stroke="#fff" stroke-opacity=".22" stroke-width="1.6" stroke-linecap="round"/>` +
    `<path d="M6 38C20 34 42 34 56 38C58.5 41 58.5 46 56 49C42 45 20 45 6 49C3.5 46 3.5 41 6 38Z" fill="url(#${id('fur')})"/>` +
    `<path d="M8 39.5c3-1 5 .6 8-.4s5 .5 8-.3 5 .6 8-.2 5 .5 8-.2 5 .6 8-.1" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round"/>` +
    `<circle cx="57.5" cy="31" r="6" fill="url(#${id('pom')})"/>` +
    `</svg>`
  );
}

function createGarlands() {
  if (garlands.length) return;
  for (const host of document.querySelectorAll<HTMLElement>('.site-header .hd, .site-header .mh')) {
    const wrap = document.createElement('div');
    wrap.className = 'ny-garland';
    wrap.setAttribute('aria-hidden', 'true');
    host.prepend(wrap);
    const hat = document.createElement('div');
    hat.className = 'ny-hat';
    hat.setAttribute('aria-hidden', 'true');
    hat.innerHTML = hatSvg(garlands.length);
    host.append(hat);
    const g: Garland = { host, wrap, hat, ro: new ResizeObserver(frame(() => drawGarland(g))) };
    // .mh растёт при открытии меню — следим за строкой бара, а не за всей панелью
    g.ro.observe(host.querySelector('.mh__bar') ?? host);
    garlands.push(g);
    drawGarland(g);
  }
}

function removeGarlands() {
  for (const g of garlands.splice(0)) {
    g.ro.disconnect();
    g.wrap.remove();
    g.hat.remove();
  }
}

// ─────────────────────────── Снегопад ───────────────────────────
// Несколько десятков <i> с CSS-анимацией transform в fixed-слое без событий мыши, под шапкой и кнопками.
// Не идёт при «уменьшить движение» и режиме экономии трафика; на телефоне снежинок меньше.

let snowScheduled = false;

function scheduleSnow() {
  if (snow || snowScheduled) return;
  snowScheduled = true;
  const start = () => {
    if (!snowScheduled) return;
    snowScheduled = false;
    if (root.hasAttribute('data-ny')) createSnow();
  };
  const idle = () => ('requestIdleCallback' in window ? requestIdleCallback(start, { timeout: 2500 }) : setTimeout(start, 400));
  if (document.readyState === 'complete') idle();
  else addEventListener('load', idle, { once: true });
}

function snowDisabled(): boolean {
  return !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
}

function createSnow() {
  if (snow || reduced.matches || snowDisabled()) return;
  const count = desktop.matches ? 72 : 32;
  snow = document.createElement('div');
  snow.className = 'ny-snow';
  snow.setAttribute('aria-hidden', 'true');
  const rnd = (min: number, max: number) => min + Math.random() * (max - min);
  for (let i = 0; i < count; i++) {
    const flake = document.createElement('i');
    const crystal = i % 6 === 0;
    const size = crystal ? rnd(11, 17) : rnd(3, i % 5 === 0 ? 8 : 6);
    const duration = rnd(12, 24) * (size > 7 ? 0.9 : 1.1);
    if (crystal) flake.className = 'is-crystal';
    flake.style.cssText =
      `--x:${rnd(0, 100).toFixed(2)}vw;--s:${size.toFixed(1)}px;--o:${rnd(0.6, 1).toFixed(2)};` +
      `--d:${duration.toFixed(1)}s;--delay:${(-rnd(0, duration)).toFixed(1)}s;--drift:${rnd(-60, 60).toFixed(0)}px;--r:${rnd(-180, 180).toFixed(0)}deg`;
    snow.append(flake);
  }
  document.body.append(snow);
}

function removeSnow() {
  snowScheduled = false;
  snow?.remove();
  snow = null;
}

// ─────────────────────────── Включение и кнопка ───────────────────────────

function prefOff(): boolean {
  try {
    return localStorage.getItem(PREF_KEY) === 'off';
  } catch {
    return false;
  }
}

function apply(on: boolean) {
  root.toggleAttribute('data-ny', on);
  const label = on ? 'Выключить новогоднее настроение' : 'Включить новогоднее настроение';
  for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-ny-toggle]')) {
    btn.setAttribute('aria-pressed', String(on));
    btn.setAttribute('aria-label', label);
  }
  if (on) {
    createGarlands();
    createCaps();
    scheduleSnow();
  } else {
    removeGarlands();
    removeCaps();
    removeSnow();
  }
}

if (season) {
  apply(!prefOff());

  // шапки: после загрузки картинок и шрифтов высоты блоков меняются
  addEventListener('load', scheduleCaps, { once: true });
  document.fonts?.ready.then(scheduleCaps);
  addEventListener('resize', scheduleCaps, { passive: true });
  desktop.addEventListener('change', () => {
    scheduleCaps();
    if (snow) {
      removeSnow();
      createSnow();
    }
  });
  reduced.addEventListener('change', () => {
    removeSnow();
    if (root.hasAttribute('data-ny')) scheduleSnow();
  });

  let tipTimer = 0;
  document.addEventListener('click', (event) => {
    const btn = (event.target as Element | null)?.closest?.<HTMLButtonElement>('[data-ny-toggle]');
    if (!btn) return;
    const on = !root.hasAttribute('data-ny');
    try {
      localStorage.setItem(PREF_KEY, on ? 'on' : 'off');
    } catch {
      /* выбор действует до перезагрузки */
    }
    apply(on);
    // на сенсорных экранах наведения нет — подсказку показываем 2 секунды после нажатия
    if (!matchMedia('(hover: hover)').matches) {
      const box = btn.closest('[data-ny-root]');
      box?.classList.add('is-tip');
      clearTimeout(tipTimer);
      tipTimer = window.setTimeout(() => box?.classList.remove('is-tip'), 2000);
    }
  });

  // выбор, сделанный в другой вкладке
  addEventListener('storage', (event) => {
    if (event.key === PREF_KEY || event.key === null) apply(!prefOff());
  });
}

