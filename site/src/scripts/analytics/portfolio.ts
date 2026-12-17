import { enabled, goals, page, track } from './core';
import { section } from './context';
import { journey } from './journey';

type Work = {
  frames: string[];
  portfolio_id: string;
  portfolio_category: string;
  project_id: string;
  content_type: string;
  item_id: string;
  portfolio_type: string;
};
const sessions = new Map<HTMLElement, () => void>();

export function openWork(dialog: HTMLDialogElement) {
  if (!dialog.open || dialog.inert) return;
  const root = dialog.querySelector<HTMLElement>('[data-work]');
  if (root) observe(root, dialog);
}

function observe(root: HTMLElement, dialog?: HTMLDialogElement) {
  if (!enabled() || sessions.has(root) || !root.dataset.work) return;
  const { frames, ...work } = JSON.parse(root.dataset.work) as Work;
  const id = dialog?.id;
  const card = id ? document.querySelector('[data-modal-open="' + CSS.escape(id) + '"]') : root;
  // Адаптивные копии одного поста занимают одну позицию.
  const cards = id ? [...document.querySelectorAll<HTMLElement>('[data-modal-open]')].filter(button => {
    const target = document.getElementById(button.dataset.modalOpen!);
    const raw = target?.querySelector<HTMLElement>('[data-work]')?.dataset.work;
    return raw && JSON.parse(raw).content_type === work.content_type;
  }) : [];
  const order = [...new Set([...cards].map(c => c.dataset.modalOpen))];
  const total = frames.length;
  const params = {
    ...page(), ...section(card), ...work,
    ...(id && card ? { portfolio_position: order.indexOf(id) + 1 } : {}),
    slide_total: total, ...(total > 1 ? { series_id: 'series_' + work.portfolio_id } : {}),
  };
  const seen = new Set<number>();
  const pending = new Map<Element, number>();
  const slides = [...root.querySelectorAll<HTMLElement>('[data-slide], .strip__item, [data-yg-slide]')];
  let opened = false;
  // Название для пути до заявки: заголовок диалога или ближайшего блока с подписью.
  const labelled = dialog?.getAttribute('aria-labelledby');
  const title = (labelled && document.getElementById(labelled)?.textContent) ||
    root.closest<HTMLElement>('[aria-label]')?.getAttribute('aria-label') || undefined;
  function start() {
    if (opened) return;
    opened = true;
    track(goals.portfolio, params);
    journey.work(work.portfolio_id, title, work.portfolio_type, total);
  }
  if (dialog) start();
  const depth = () => ({ slides_viewed: seen.size, depth_percent: Math.floor(100 * seen.size / total) });
  const visible = new Set<HTMLElement>();
  function sample() {
    const blocked = document.hidden || !enabled() || (dialog
      ? !dialog.open || dialog.inert || !dialog.classList.contains('is-visible') ||
        dialog.matches('.is-swapping,.is-closing,.is-dragging')
      : !!document.querySelector('dialog[open]'));
    if (blocked) { pending.clear(); return; }
    for (const el of visible) {
      const index = slides.indexOf(el);
      if (seen.has(index) || !frames[index]) continue;
      const image = el.querySelector('img');
      const rect = el.getBoundingClientRect();
      const clip = el.closest('[data-pm-viewport],[data-gallery-viewport],[data-carousel-track],[data-yg-vp]')?.getBoundingClientRect();
      const width = Math.min(innerWidth, clip?.right ?? innerWidth, rect.right) - Math.max(0, clip?.left ?? 0, rect.left);
      const height = Math.min(innerHeight, clip?.bottom ?? innerHeight, rect.bottom) - Math.max(0, clip?.top ?? 0, rect.top);
      // Панорама может быть шире телефона. Сравниваем с доступной площадью окна.
      const area = Math.min(innerWidth, clip?.width ?? innerWidth, rect.width) *
        Math.min(innerHeight, clip?.height ?? innerHeight, rect.height);
      if (!image?.complete || !image.naturalWidth || area <= 0 || width <= 0 || height <= 0 ||
          width * height < area / 2 || el.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) === false) {
        pending.delete(el);
        continue;
      }
      const now = performance.now();
      if (!pending.has(el)) pending.set(el, now);
      if (now - pending.get(el)! < 500) continue;
      start();
      seen.add(index);
      pending.delete(el);
      track(goals.slide, { ...params, slide_id: frames[index], slide_index: index + 1 });
      journey.slide(work.portfolio_id, index);
      if (seen.size === total) track(goals.complete, { ...params, ...depth() });
    }
  }
  // Наблюдаем только реальные кадры открытой работы. Пересечение учитывает
  // обрезку галереей и окном. Скрытые шаблоны, превью и соседние работы исключены.
  const observer = total > 1 && 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!(entry.target instanceof HTMLElement)) continue;
      if (entry.isIntersecting && entry.intersectionRatio > 0) visible.add(entry.target);
      else {
        visible.delete(entry.target);
        pending.delete(entry.target);
      }
    }
    sample();
  }, { threshold: [0, 0.001, 0.5] }) : undefined;
  slides.forEach(el => observer?.observe(el));
  const timer = observer && window.setInterval(sample, 120);
  document.addEventListener('visibilitychange', sample);
  sessions.set(root, () => {
    sessions.delete(root);
    observer?.disconnect();
    clearInterval(timer);
    document.removeEventListener('visibilitychange', sample);
    if (opened && total > 1) track(goals.close, { ...params, ...depth() });
  });
}

function resume() {
  if (!enabled()) {
    sessions.forEach(stop => stop());
    return;
  }
  document.querySelectorAll<HTMLDialogElement>('dialog[open]').forEach(openWork);
  document.querySelectorAll<HTMLElement>('[data-work]').forEach(root => { if (!root.closest('dialog')) observe(root); });
}
function close(event: Event) {
  if (!(event.target instanceof HTMLDialogElement) || event.target.open) return;
  const root = event.target.querySelector<HTMLElement>('[data-work]');
  if (root) sessions.get(root)?.();
}
// swap закрывает старый dialog нативно, обычное закрытие также вызывает modal:close.
document.addEventListener('close', close, true);
document.addEventListener('modal:close', close, true);
document.addEventListener('jr:consent', resume);
window.addEventListener('pagehide', () => sessions.forEach(stop => stop()));
window.addEventListener('pageshow', resume);
resume();
