// Логика общей модалки (UI_SPEC §3.3). Подключается из Modal.astro, повторный вызов безопасен.
import { prefersReducedMotion } from './motion';

type ModalApi = {
  open: (id: string, trigger?: HTMLElement | null) => void;
  close: (id?: string) => void;
  /** Плавно переключить на другую модалку без закрытия (соседние посты/сторис); dir: 1 — вперёд, −1 — назад (по умолчанию из порядка в DOM) */
  swap: (fromId: string, toId: string, opts?: { dir?: 1 | -1 }) => void;
  /** Идёт переход swap() — новые переключения игнорируются */
  busy: () => boolean;
};

declare global {
  interface Window {
    jrModal?: ModalApi;
  }
}

const FAST = () => (prefersReducedMotion() ? 0 : 200);
const BASE = () => (prefersReducedMotion() ? 0 : 300);

// Не фиксируем body: иначе pushState сохраняет для исходной страницы позицию 0.
// При смене диалогов восстанавливаем позицию только после закрытия последнего.
let lockCount = 0;
let savedScroll = { top: 0, left: 0 };

function lockScroll() {
  if (lockCount++ > 0) return;
  savedScroll = { top: window.scrollY, left: window.scrollX };
  document.documentElement.classList.add('modal-open');
}

function unlockScroll() {
  if (--lockCount > 0) return;
  document.documentElement.classList.remove('modal-open');
  window.scrollTo({ ...savedScroll, behavior: 'instant' });
}

const triggers = new WeakMap<HTMLDialogElement, HTMLElement | null>();

function open(id: string, trigger?: HTMLElement | null, opts: { instant?: boolean } = {}) {
  const dlg = document.getElementById(id) as HTMLDialogElement | null;
  if (!dlg || dlg.open) return;
  triggers.set(dlg, trigger ?? (document.activeElement as HTMLElement | null));
  lockScroll();
  dlg.showModal();
  dlg.classList.remove('is-closing');
  // instant (переключение между соседними модалками): без fade/scale — «въезд» делает swap()
  if (opts.instant) dlg.classList.add('is-visible');
  else requestAnimationFrame(() => requestAnimationFrame(() => dlg.classList.add('is-visible')));
  dlg.querySelector<HTMLElement>('[data-modal-close]')?.focus({ preventScroll: true });
  dlg.dispatchEvent(new CustomEvent('modal:open', { detail: { trigger } }));
}

function close(id?: string, opts: { restoreFocus?: boolean; silent?: boolean } = {}) {
  const dlg = (id ? document.getElementById(id) : document.querySelector('dialog[data-modal][open]')) as HTMLDialogElement | null;
  if (!dlg?.open || dlg.inert || dlg.classList.contains('is-closing')) return;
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

/** Длительность и кривая «листания» между модалками (UI_SPEC §3.3): как смена сторис/постов в Instagram */
const SWAP_MS = () => (prefersReducedMotion() ? 0 : 360);
const SWAP_EASE = 'cubic-bezier(.32, .72, 0, 1)';
/** Максимум ожидания загрузки первого кадра новой модалки, мс (пока старая остаётся на месте) */
const SWAP_WAIT_MS = 450;

let swapBusy = false;

/** Движущийся слой модалки: [data-swap-slide] (сторис — .sv__stage, посты — .pm__dialog), иначе всё окно */
const slideOf = (dlg: HTMLDialogElement) =>
  dlg.querySelector<HTMLElement>('[data-swap-slide]') ?? dlg.querySelector<HTMLElement>('.modal__window');

/**
 * Плавный переход к соседней модалке без закрытия и без перезагрузки: обе <dialog> открыты одновременно,
 * содержимое старой уезжает в сторону, новой — приезжает (translateX + лёгкий scale + opacity).
 * Фон и блокировка скролла не мигают: у новой окно прозрачное, пока идёт анимация (.is-swapping), счётчик блокировки не падает до 0.
 * Направление — по порядку модалок в DOM (следующая → справа налево) или явно через opts.dir.
 */
function swap(fromId: string, toId: string, opts: { dir?: 1 | -1 } = {}) {
  const from = document.getElementById(fromId) as HTMLDialogElement | null;
  const to = document.getElementById(toId) as HTMLDialogElement | null;
  if (!to || to.open || from === to || from?.classList.contains('is-closing')) return;
  if (!from || !from.open) {
    open(toId);
    return;
  }
  if (swapBusy) return; // быстрые повторные клики игнорируем, пока идёт переход
  swapBusy = true;

  const trigger = triggers.get(from) ?? null;
  const dir = opts.dir ?? (from.compareDocumentPosition(to) & Node.DOCUMENT_POSITION_FOLLOWING ? 1 : -1);

  to.classList.add('is-swapping');
  open(toId, trigger, { instant: true }); // события modal:open → подставляют слайды, обновляют адрес
  from.setAttribute('inert', '');

  const a = slideOf(from);
  const b = slideOf(to);
  if (b) b.style.opacity = '0'; // пока новый кадр не готов, старый остаётся на экране

  const finish = () => {
    b?.style.removeProperty('opacity');
    to.classList.remove('is-swapping');
    from.close();
    from.classList.remove('is-visible', 'is-closing');
    from.style.removeProperty('--drag');
    from.removeAttribute('inert');
    unlockScroll();
    swapBusy = false;
  };

  const run = async () => {
    const dur = SWAP_MS();
    if (!a || !b || dur === 0) return finish();

    // ждём первый видимый кадр новой модалки (decode), но не дольше SWAP_WAIT_MS
    const img = to.querySelector<HTMLImageElement>('[data-slide]:not([hidden]) img, .pm__slide img');
    if (img && !(img.complete && img.naturalWidth > 0)) {
      img.loading = 'eager';
      await Promise.race([img.decode().catch(() => {}), new Promise((r) => window.setTimeout(r, SWAP_WAIT_MS))]);
    }

    const shift = Number(b.dataset.swapShift ?? 100);
    const scale = Number(b.dataset.swapScale ?? 1);
    const frame = (x: number, sc: number, o: number): Keyframe => ({ transform: `translateX(${x}%) scale(${sc})`, opacity: o });
    const timing: KeyframeAnimationOptions = { duration: dur, easing: SWAP_EASE, fill: 'both' };
    const out = a.animate([frame(0, 1, 1), frame(-dir * shift, scale, 0)], timing);
    const into = b.animate([frame(dir * shift, scale, 0), frame(0, 1, 1)], timing);
    b.style.removeProperty('opacity');
    await Promise.allSettled([out.finished, into.finished]);
    out.cancel();
    into.cancel();
    finish();
  };
  void run();
}

function initSwipe(dlg: HTMLDialogElement) {
  const win = dlg.querySelector<HTMLElement>('.modal__window');
  if (!win) return;
  const body = win.querySelector<HTMLElement>('.modal__body');
  let startY = 0;
  let dy = 0;
  let active = false;
  win.addEventListener(
    'touchstart',
    (e) => {
      if (window.innerWidth >= 768 || win.scrollTop > 0 || (body?.scrollTop ?? 0) > 0) return;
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
  window.jrModal = { open, close, swap, busy: () => swapBusy };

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
