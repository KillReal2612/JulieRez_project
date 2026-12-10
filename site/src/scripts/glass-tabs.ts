// Liquid Glass tabs: положение индикатора и «капля» при смене вкладки (UI_SPEC §3.6, компонент ui/GlassTabs.astro).
// Капля — общий модуль goo-drop.ts (тот же, что у меню): форма и тайминги из раскадровки Figma 2092:5674.
import { playGooDrop, type GooPlayback } from './goo-drop';
import { prefersReducedMotion } from './motion';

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
  let flowing: GooPlayback | null = null;

  const box = (el: HTMLElement) => ({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight });

  const place = () => {
    const t = current;
    if (!t || !t.offsetWidth) return;
    const b = box(t);
    Object.assign(ind.style, { left: `${b.x}px`, top: `${b.y}px`, width: `${b.w}px`, height: `${b.h}px` });
  };

  const stopFlow = () => {
    if (!flowing) return;
    flowing.cancel();
    flowing = null;
    root.classList.remove('is-flowing');
  };

  const canFlow = () => !prefersReducedMotion() && root.offsetWidth > 0;

  function flow(from: HTMLElement, to: HTMLElement) {
    stopFlow();
    if (!canFlow()) return place();
    root.classList.add('is-flowing');
    const playback = playGooDrop(root, box(from), box(to));
    flowing = playback;
    playback.finished.then(() => {
      if (flowing !== playback) return; // начался другой переход
      flowing = null;
      root.classList.remove('is-flowing');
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
