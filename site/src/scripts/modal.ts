// Логика общей модалки (UI_SPEC §3.3). Подключается из Modal.astro, повторный вызов безопасен.
import { prefersReducedMotion } from './motion';

type ModalApi = {
  open: (id: string, trigger?: HTMLElement | null) => void;
  close: (id?: string) => void;
  /** Переключить на другую модалку без закрытия (соседние посты/сторис) */
  swap: (fromId: string, toId: string) => void;
};

declare global {
  interface Window {
    jrModal?: ModalApi;
  }
}

const FAST = () => (prefersReducedMotion() ? 0 : 200);
const BASE = () => (prefersReducedMotion() ? 0 : 300);

let scrollY = 0;
let lockCount = 0;

function lockScroll() {
  if (lockCount++ > 0) return;
  scrollY = window.scrollY;
  const sbw = window.innerWidth - document.documentElement.clientWidth;
  Object.assign(document.body.style, { position: 'fixed', top: `-${scrollY}px`, left: '0', right: '0', paddingRight: `${sbw}px` });
}

function unlockScroll() {
  if (--lockCount > 0) return;
  lockCount = 0;
  Object.assign(document.body.style, { position: '', top: '', left: '', right: '', paddingRight: '' });
  window.scrollTo({ top: scrollY, behavior: 'instant' as ScrollBehavior });
}

const triggers = new WeakMap<HTMLDialogElement, HTMLElement | null>();

function open(id: string, trigger?: HTMLElement | null) {
  const dlg = document.getElementById(id) as HTMLDialogElement | null;
  if (!dlg || dlg.open) return;
  triggers.set(dlg, trigger ?? (document.activeElement as HTMLElement | null));
  lockScroll();
  dlg.showModal();
  dlg.classList.remove('is-closing');
  requestAnimationFrame(() => requestAnimationFrame(() => dlg.classList.add('is-visible')));
  dlg.querySelector<HTMLElement>('[data-modal-close]')?.focus();
  dlg.dispatchEvent(new CustomEvent('modal:open', { detail: { trigger } }));
}

function close(id?: string, opts: { restoreFocus?: boolean; silent?: boolean } = {}) {
  const dlg = (id ? document.getElementById(id) : document.querySelector('dialog[data-modal][open]')) as HTMLDialogElement | null;
  if (!dlg || !dlg.open) return;
  dlg.classList.add('is-closing');
  dlg.classList.remove('is-visible');
  window.setTimeout(() => {
    dlg.close();
    dlg.classList.remove('is-closing');
    dlg.style.removeProperty('--drag');
    unlockScroll();
    if (opts.restoreFocus !== false) triggers.get(dlg)?.focus({ preventScroll: true });
    if (!opts.silent) dlg.dispatchEvent(new CustomEvent('modal:close'));
  }, FAST());
}

function swap(fromId: string, toId: string) {
  const from = document.getElementById(fromId) as HTMLDialogElement | null;
  const to = document.getElementById(toId) as HTMLDialogElement | null;
  if (!from || !to) return;
  const trigger = triggers.get(from) ?? null;
  lockScroll(); // держим блокировку на время перехода
  close(fromId, { restoreFocus: false, silent: true });
  window.setTimeout(() => {
    open(toId, trigger);
    unlockScroll();
  }, FAST());
}

function initSwipe(dlg: HTMLDialogElement) {
  const win = dlg.querySelector<HTMLElement>('.modal__window');
  if (!win) return;
  let startY = 0;
  let dy = 0;
  let active = false;
  win.addEventListener(
    'touchstart',
    (e) => {
      if (window.innerWidth >= 768 || win.scrollTop > 0) return;
      active = true;
      startY = e.touches[0].clientY;
      dy = 0;
    },
    { passive: true },
  );
  win.addEventListener(
    'touchmove',
    (e) => {
      if (!active) return;
      dy = Math.max(0, e.touches[0].clientY - startY);
      if (dy > 0) {
        dlg.classList.add('is-dragging');
        dlg.style.setProperty('--drag', `${dy}px`);
      }
    },
    { passive: true },
  );
  win.addEventListener('touchend', () => {
    if (!active) return;
    active = false;
    dlg.classList.remove('is-dragging');
    if (dy > 80) close(dlg.id);
    else dlg.style.removeProperty('--drag');
  });
}

export function initModals() {
  if (window.jrModal) return;
  window.jrModal = { open, close, swap };

  document.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    const opener = target.closest<HTMLElement>('[data-modal-open]');
    if (opener) {
      e.preventDefault();
      open(opener.dataset.modalOpen!, opener);
      return;
    }
    if (target.closest('[data-modal-close]')) {
      close(target.closest('dialog')?.id);
      return;
    }
    // клик по фону (сам <dialog>, вне окна)
    if (target instanceof HTMLDialogElement && target.matches('[data-modal]')) close(target.id);
  });

  document.querySelectorAll<HTMLDialogElement>('dialog[data-modal]').forEach((dlg) => {
    dlg.addEventListener('cancel', (e) => {
      e.preventDefault();
      close(dlg.id);
    });
    initSwipe(dlg);
  });

  void BASE;
}
