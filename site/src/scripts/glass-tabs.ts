// Liquid Glass tabs: положение индикатора и «капля» при смене вкладки (UI_SPEC §3.6, компонент ui/GlassTabs.astro).
// Капля — тот же приём, что в шапке (Header.astro, UI_SPEC §1): две белые капли в слое с SVG-фильтром #goo,
// передняя летит с перелётом, задняя догоняет с задержкой 90 мс, в середине пути капли слегка сплющиваются.
import { SPRING_NAV, prefersReducedMotion } from './motion';

const STORAGE = 'gt-prev:';

const isActive = (t: HTMLElement) => t.getAttribute('aria-selected') === 'true' || t.getAttribute('aria-current') === 'page';

function init(root: HTMLElement) {
  if (root.dataset.gtInit) return;
  root.dataset.gtInit = '1';
  const ind = root.querySelector<HTMLElement>('.gt__ind')!;
  const tabs = [...root.querySelectorAll<HTMLElement>('.gt__tab')];
  const isLinks = tabs.every((t) => t instanceof HTMLAnchorElement);
  const groupId = STORAGE + (root.getAttribute('aria-label') ?? '');
  let current = tabs.find(isActive) ?? null;
  let flowing: { layer: HTMLElement; anims: Animation[] } | null = null;

  const box = (el: HTMLElement) => ({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight });

  const place = () => {
    const t = current;
    if (!t || !t.offsetWidth) return;
    const b = box(t);
    Object.assign(ind.style, { left: `${b.x}px`, top: `${b.y}px`, width: `${b.w}px`, height: `${b.h}px` });
  };

  const stopFlow = () => {
    if (!flowing) return;
    flowing.anims.forEach((a) => a.cancel());
    flowing.layer.remove();
    flowing = null;
    root.classList.remove('is-flowing');
  };

  const canFlow = () => !prefersReducedMotion() && CSS.supports('filter', 'url(#goo)') && root.offsetWidth > 0;

  function flow(from: HTMLElement, to: HTMLElement) {
    stopFlow();
    if (!canFlow()) return place();
    const a = box(from);
    const b = box(to);
    const layer = document.createElement('div');
    layer.className = 'gt__goo';
    layer.setAttribute('aria-hidden', 'true');
    const lead = document.createElement('span');
    const trail = document.createElement('span');
    lead.className = trail.className = 'gt__blob';
    for (const blob of [lead, trail]) {
      Object.assign(blob.style, { width: `${a.w}px`, height: `${a.h}px`, transform: `translate(${a.x}px, ${a.y}px)` });
      layer.append(blob);
    }
    root.append(layer);
    root.classList.add('is-flowing');

    // пружина stiffness 380 / damping 28 → ~520 мс с лёгким перелётом (как в шапке)
    const duration = Math.max(280, Math.round(((2 * Math.PI) / Math.sqrt(SPRING_NAV.stiffness)) * 1000 * 0.9));
    const sq = a.h ? (a.h - 4) / a.h : 1; // сплющивание в середине пути: 44 → 40 px
    const frames = (scale = 1): Keyframe[] => [
      { width: `${a.w}px`, height: `${a.h}px`, transform: `translate(${a.x}px, ${a.y}px) scaleY(1)` },
      {
        width: `${(a.w + b.w) / 2}px`,
        height: `${(a.h + b.h) / 2}px`,
        transform: `translate(${(a.x + b.x) / 2}px, ${(a.y + b.y) / 2}px) scaleY(${sq}) scale(${scale})`,
        offset: 0.45,
      },
      { width: `${b.w}px`, height: `${b.h}px`, transform: `translate(${b.x}px, ${b.y}px) scaleY(1)` },
    ];
    const anims = [
      lead.animate(frames(), { duration, easing: 'cubic-bezier(.34, 1.56, .64, 1)', fill: 'forwards' }),
      trail.animate(frames(0.7), { duration: 420, delay: 90, easing: 'cubic-bezier(.22, .61, .36, 1)', fill: 'forwards' }),
    ];
    const state = { layer, anims };
    flowing = state;
    Promise.allSettled(anims.map((x) => x.finished)).then(() => {
      if (flowing !== state) return; // начался другой переход
      stopFlow();
      place();
    });
  }

  // смена активной вкладки (aria-selected / aria-current выставляет логика страницы)
  new MutationObserver(() => {
    const next = tabs.find(isActive) ?? null;
    if (!next || next === current) return;
    const prev = current;
    current = next;
    if (prev && root.classList.contains('is-ready')) flow(prev, next);
    else place();
  }).observe(root, { attributes: true, attributeFilter: ['aria-selected', 'aria-current'], subtree: true });

  // вкладки-ссылки: запоминаем, откуда ушли, — капля проиграется на новой странице
  if (isLinks) {
    tabs.forEach((t) =>
      t.addEventListener('click', (e) => {
        const ev = e as MouseEvent;
        if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || ev.button !== 0) return;
        if (current && t !== current) sessionStorage.setItem(groupId, current.dataset.tab ?? '');
      }),
    );
  }

  place();
  new ResizeObserver(() => {
    if (!flowing) place();
  }).observe(root);
  document.fonts?.ready.then(() => !flowing && place());
  root.classList.add('is-ready');

  if (isLinks && current) {
    const fromKey = sessionStorage.getItem(groupId);
    sessionStorage.removeItem(groupId);
    const from = fromKey ? tabs.find((t) => t.dataset.tab === fromKey) : null;
    if (from && from !== current) flow(from, current);
  }
}

document.querySelectorAll<HTMLElement>('[data-glass-tabs]').forEach(init);
