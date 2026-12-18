// Winter Edition: глобальное решение — в админке («Оформление»), выбор посетителя — в localStorage.
// html[data-winter-season] — сезон включён (видна кнопка со снежинкой), html[data-winter] — показываем снег и ёлочку.
// Ранняя установка атрибутов до отрисовки — инлайн-скрипт в BaseLayout (по сохранённому ответу API).

const SEASON_KEY = 'jr.winter.season';
const PREF_KEY = 'jr.winter';
const TTL = 10 * 60 * 1000;
const root = document.documentElement;

type Season = { active: boolean; at: number };

function read<T>(key: string): T | null {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null; } catch { return null; }
}
function prefOff(): boolean {
  try { return localStorage.getItem(PREF_KEY) === 'off'; } catch { return false; }
}

let season = read<Season>(SEASON_KEY)?.active === true;

function apply(choice = !prefOff()) {
  const on = season && choice;
  root.toggleAttribute('data-winter-season', season);
  root.toggleAttribute('data-winter', on);
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-winter-toggle]')) {
    button.hidden = !season;
    button.setAttribute('aria-pressed', String(on));
    button.title = on ? 'Выключить зимнее оформление' : 'Включить зимнее оформление';
  }
  if (on) scheduleSnow(); else removeSnow();
}

// ── Снег: несколько десятков <i> с CSS-анимацией transform, слой fixed без событий мыши ──
let snow: HTMLElement | null = null;
let scheduled = false;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const mobile = matchMedia('(max-width: 767px)');

/** Снег — после загрузки и в простое, чтобы не мешать первой отрисовке (LCP). */
function scheduleSnow() {
  if (snow || scheduled) return;
  scheduled = true;
  const start = () => {
    if (!scheduled) return;
    scheduled = false;
    if (root.hasAttribute('data-winter')) createSnow();
  };
  const idle = () => ('requestIdleCallback' in window ? requestIdleCallback(start, { timeout: 2500 }) : setTimeout(start, 400));
  if (document.readyState === 'complete') idle(); else addEventListener('load', idle, { once: true });
}

function createSnow() {
  if (snow || reduced.matches) return;
  const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
  const count = saveData ? 0 : mobile.matches ? 16 : 38;
  if (!count) return;
  snow = document.createElement('div');
  snow.className = 'winter-snow';
  snow.setAttribute('aria-hidden', 'true');
  const rnd = (min: number, max: number) => min + Math.random() * (max - min);
  for (let i = 0; i < count; i++) {
    const flake = document.createElement('i');
    const size = rnd(3, i % 7 === 0 ? 9 : 6.5);
    const duration = rnd(11, 22) * (size > 6 ? 0.85 : 1.1);
    flake.style.cssText =
      `--x:${rnd(0, 100).toFixed(2)}vw;--s:${size.toFixed(1)}px;--o:${rnd(0.45, 0.95).toFixed(2)};` +
      `--d:${duration.toFixed(1)}s;--delay:${(-rnd(0, duration)).toFixed(1)}s;--drift:${rnd(-60, 60).toFixed(0)}px`;
    snow.append(flake);
  }
  document.body.append(snow);
}

function removeSnow() {
  scheduled = false;
  snow?.remove();
  snow = null;
}

reduced.addEventListener('change', () => { removeSnow(); if (root.hasAttribute('data-winter')) scheduleSnow(); });
mobile.addEventListener('change', () => { if (snow) { removeSnow(); createSnow(); } });

// ── Кнопка со снежинкой в шапке: снег, ёлочка и прочий сезонный декор — одним нажатием ──
document.addEventListener('click', (event) => {
  if (!(event.target as Element | null)?.closest?.('[data-winter-toggle]')) return;
  const on = !root.hasAttribute('data-winter');
  try { localStorage.setItem(PREF_KEY, on ? 'on' : 'off'); } catch { /* выбор действует до перезагрузки */ }
  apply(on);
});

// Другая вкладка поменяла выбор или узнала новый сезон
addEventListener('storage', (event) => {
  if (event.key === PREF_KEY || event.key === SEASON_KEY || event.key === null) {
    season = read<Season>(SEASON_KEY)?.active === true;
    apply();
  }
});

// ── Сезон из админки: /api/site/winter, не чаще раза в 10 минут ──
async function refresh() {
  const cached = read<Season>(SEASON_KEY);
  if (cached && Date.now() - cached.at < TTL) return;
  try {
    const response = await fetch('/api/site/winter', { credentials: 'omit', cache: 'no-cache', headers: { Accept: 'application/json' } });
    if (!response.ok) return;
    const data = (await response.json()) as { active?: unknown };
    season = data.active === true;
    try { localStorage.setItem(SEASON_KEY, JSON.stringify({ active: season, at: Date.now() })); } catch { /* только на эту страницу */ }
    apply();
  } catch { /* API недоступен — остаётся сохранённое состояние */ }
}

apply();
void refresh();
