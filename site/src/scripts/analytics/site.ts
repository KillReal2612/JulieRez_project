import { openWork } from './portfolio';
import { enabled, goals, page, syncPage, track } from './core';
import { beginModal, blocks, clearModal, formContext, position, section } from './context';

// Ограничиваем расчёты элементами в окне. Таймер прерывается при уходе
// вкладки в фон, открытии диалога или выходе из зоны просмотра.
const visible = new Set<Element>();
const timers = new Map<Element, number>();
const ids = new Map<Element, string>();
function measure() {
  const dialog = document.querySelector('dialog[open]:not([inert])');
  const banner = document.querySelector('[data-cookie-banner]:not([hidden])');
  const bottom = !dialog && banner ? banner.getBoundingClientRect().top : innerHeight;
  for (const [el, id] of ids) {
    const form = el.matches('form');
    const eligible = enabled() && !document.hidden && visible.has(el) && (!dialog || dialog.contains(el));
    const rect = eligible ? el.getBoundingClientRect() : null;
    const height = rect ? Math.min(rect.bottom, bottom) - Math.max(rect.top, 0) : 0;
    const shown = rect && height > 0 && (form || height >= Math.min(rect.height, innerHeight) / 2);
    if (!shown) {
      clearTimeout(timers.get(el));
      timers.delete(el);
    } else if (form) {
      const context = formContext(el);
      track(goals.view, context, context.form_id + ':' + context.cta_id);
    } else if (!timers.has(el)) {
      timers.set(el, window.setTimeout(() => {
        measure();
        if (timers.has(el)) track(goals.section, section(el), id);
      }, 1000));
    }
  }
}
let queued = false;
function schedule() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; measure(); });
}
if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(entries => {
    for (const e of entries) {
      if (e.isIntersecting && e.intersectionRect.height > 0) visible.add(e.target);
      else visible.delete(e.target);
    }
    measure();
  }, { threshold: [0, 0.001, 0.5] });
  blocks.forEach((id, el) => ids.set(el, id));
  document.querySelectorAll('[data-contact-form]').forEach(el =>
    ids.set(el, el.closest('dialog') ? 'contact_modal' : 'contact_inline'));
  ids.forEach((_, el) => observer.observe(el));
  document.addEventListener('scroll', schedule, { capture: true, passive: true });
  window.addEventListener('resize', schedule);
  document.addEventListener('visibilitychange', measure);
  document.addEventListener('jr:consent', measure);
  document.addEventListener('close', schedule, true);
}

function opened(dialog: HTMLDialogElement) {
  syncPage();
  schedule();
  openWork(dialog);
}
document.addEventListener('modal:open', e => {
  const dialog = e.target;
  const form = dialog instanceof HTMLDialogElement && dialog.querySelector('[data-contact-form]');
  if (form) {
    const trigger = (e as CustomEvent).detail?.trigger;
    const button = trigger instanceof HTMLElement && trigger.hasAttribute('data-cta-id')
      ? trigger : undefined;
    const context = beginModal(form, button);
    if (button) track(goals.cta, context);
  }
  // Обработчик самого диалога меняет путь после фазы capture.
  if (dialog instanceof HTMLDialogElement) queueMicrotask(() => opened(dialog));
}, true);
document.querySelectorAll<HTMLDialogElement>('dialog[open]').forEach(opened);
document.addEventListener('modal:close', e => {
  if (e.target instanceof Element) clearModal(e.target);
  queueMicrotask(() => { syncPage(); schedule(); });
}, true);
window.addEventListener('popstate', () => { syncPage(); schedule(); });

document.addEventListener('click', e => {
  if (!enabled() || !(e.target instanceof Element)) return;
  const link = e.target.closest<HTMLAnchorElement>('a[href]');
  if (!link) return;
  if (link.matches('[data-practice], [data-key-case]')) {
    const destination_path = link.pathname.replace(/\/$/, '');
    if (link.origin !== location.origin || !(link.dataset.practice || link.dataset.caseId)) return;
    track(goals.case, {
      ...section(link), case_id: link.dataset.practice || link.dataset.caseId!,
      ...(link.dataset.practice ? { portfolio_category: link.dataset.practice }
        : { project_id: link.dataset.projectId }),
      case_category: link.dataset.practice ? 'practice' : 'key_case', destination_path,
      case_position: position(link, link.dataset.practice ? '[data-practice]' : '[data-key-case]'),
    });
    return;
  }
  if (link.matches('[data-vk-play],[data-vk-fallback]') || link.closest('.footer__links')) return;
  const channels: Record<string, string> = {
    't.me': 'telegram', 'instagram.com': 'instagram', 'vk.com': 'vk', 'vk.ru': 'vk',
    'tiktok.com': 'tiktok', 'youtube.com': 'youtube', 'max.ru': 'max', 'ru.pinterest.com': 'pinterest',
  };
  const channel = link.protocol === 'mailto:' ? 'email' : channels[link.hostname.replace(/^www\./, '')];
  if (!channel) return;
  const block = link.closest('footer') ? { section_id: 'footer' } : section(link);
  const contact_location = block.section_id;
  const slot = link.closest('.sec')?.id ||
    (contact_location === 'socials' && channel === 'instagram'
      ? link.pathname === '/acecase_russia/' ? 'primary' : 'secondary' : '');
  track(goals.contact, {
    ...block, channel, contact_channel: channel, contact_location,
    contact_id: [page().page_id, contact_location, channel, slot].filter(Boolean).join('_'),
    contact_purpose: channel === 'email' || (channel === 'telegram' && link.closest('footer')) ? 'contact' : 'social',
  });
}, true);
