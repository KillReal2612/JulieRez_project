import { enabled, goals, page, syncPage, track } from './core';

const sections: Record<string, string> = {
  '.hero,.about,.b2b-hero,.b2c-hero,.lb-hero': 'hero',
  '#proofs': 'results', '.pains': 'situations', '.kc': 'key_cases',
  '.steps': 'directions', '.formats': 'formats', '.approach__body': 'steps',
  '.row--path': 'career', '#match': 'match',
  '.b2b-results,.b2c-s7,.lb-results': 'case_results', '.b2c-pair2': 'commercial_results',
  '#content': 'portfolio',
};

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
      track(goals.view, { form_id: id }, id);
    } else if (!timers.has(el)) {
      timers.set(el, window.setTimeout(() => {
        measure();
        if (timers.has(el)) track(goals.section, { section_id: id }, id);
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
  for (const [selector, id] of Object.entries(sections)) {
    document.querySelector('main')?.querySelectorAll(selector).forEach(el => ids.set(el, id));
  }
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
  const type = { 'm-': 'visual', 'shoot-': 'shoots', 'post-': 'posts', 'story-': 'stories' };
  for (const [prefix, portfolio_type] of Object.entries(type)) {
    if (dialog.id.startsWith(prefix)) {
      track(goals.portfolio, { portfolio_type, item_id: dialog.id.slice(prefix.length) });
      break;
    }
  }
}
document.addEventListener('modal:open', e => {
  const dialog = e.target;
  // Обработчик самого диалога меняет путь после фазы capture.
  if (dialog instanceof HTMLDialogElement) queueMicrotask(() => opened(dialog));
}, true);
document.querySelectorAll<HTMLDialogElement>('dialog[open]').forEach(opened);
document.addEventListener('modal:close', () => queueMicrotask(() => { syncPage(); schedule(); }), true);
window.addEventListener('popstate', () => { syncPage(); schedule(); });

document.addEventListener('click', e => {
  if (!enabled() || !(e.target instanceof Element)) return;
  const trigger = e.target.closest<HTMLElement>('[data-modal-open="contact-dialog"]');
  if (trigger) {
    const service = trigger.closest<HTMLElement>('[data-fmt-panel]')?.dataset.fmtPanel;
    const cta_source = service ? 'formats' : page().page_id === 'not_found' && trigger.closest('main') ? '404' : 'header';
    const cta_id = service ? 'discuss_' + service : trigger.matches('.mm__cta') ? 'mobile_menu' : cta_source + '_discuss';
    track(goals.cta, { cta_id, cta_source });
    return;
  }
  const link = e.target.closest<HTMLAnchorElement>('a[href]');
  if (!link) return;
  if (link.matches('[data-practice], [data-key-case]')) {
    track(goals.case, { case_id: link.dataset.practice || link.pathname.split('/').pop()! });
    return;
  }
  if (link.matches('[data-vk-play],[data-vk-fallback]') || link.closest('.footer__links')) return;
  const name = link.hostname.replace(/^www\./, '');
  const channel = link.protocol === 'mailto:' ? 'email' : name === 't.me' ? 'telegram'
    : name === 'instagram.com' ? 'instagram' : ['vk.com','vk.ru'].includes(name) ? 'vk' : '';
  if (channel) track(goals.contact, { channel, contact_purpose: channel === 'email' ||
    (channel === 'telegram' && link.closest('footer')) ? 'contact' : 'social' });
}, true);
