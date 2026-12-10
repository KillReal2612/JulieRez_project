// Просмотр сторис (UI_SPEC §3.8): сегменты прогресса, тап по левой трети — назад, по правым двум третям — вперёд,
// стрелки и клавиши ←/→ (desktop), Esc закрывает (общий Modal). Автоплей 5 s на кадр, пауза при удержании/hover
// и скрытой вкладке; при prefers-reduced-motion автоплея нет — листание только по действию.
// Между рубриками одного клиента: «вперёд» с последнего кадра → следующая рубрика, «назад» с первого → предыдущая;
// с последней рубрики «вперёд» закрывает просмотр. Переход — jrModal.swap, адрес ?story=<slug>.
import { bindModalUrl } from './url-state';

/** С какого кадра открыть рубрику при переходе (read-once) */
const pendingStart = new Map<string, 'first' | 'last'>();
let urlApi: ReturnType<typeof bindModalUrl> | null = null;
let inited = false;
/** Подготовка просмотра соседней рубрики (подстановка кадров) — задаётся в initStories */
let ensureViewer: ((dlg: HTMLDialogElement) => unknown) | null = null;

const HOLD_MS = 220;
const MOVE_TOLERANCE = 10;
/** Минимальный горизонтальный сдвиг свайпа между рубриками, px */
const SWIPE_MIN = 56;

/** Подставить содержимое просмотра из <template> (один раз) и повесить обработчики */
function initViewer(dlg: HTMLDialogElement) {
  const root = dlg.querySelector<HTMLElement>('[data-story]')!;
  const tpl = root.querySelector<HTMLTemplateElement>('template[data-story-body]')!;
  root.append(tpl.content.cloneNode(true));
  tpl.remove();
  const frame = root.querySelector<HTMLElement>('[data-story-frame]')!;
  const slides = [...root.querySelectorAll<HTMLElement>('[data-slide]')];
  const segs = [...root.querySelectorAll<HTMLElement>('.seg')];
  const prevId = root.dataset.prevId || '';
  const nextId = root.dataset.nextId || '';
  const prevBtn = root.querySelector<HTMLButtonElement>('[data-story-prev]');
  let index = 0;
  const paused = new Set<string>();

  const setPaused = (reason: string, on: boolean) => {
    if (on) paused.add(reason);
    else paused.delete(reason);
    root.classList.toggle('is-paused', paused.size > 0);
  };

  // Предзагрузка соседних кадров: lazy → eager у следующего и предыдущего
  const warm = (i: number) => {
    slides[i]?.querySelectorAll<HTMLImageElement>('img').forEach((img) => (img.loading = 'eager'));
  };

  const show = (i: number) => {
    index = Math.max(0, Math.min(slides.length - 1, i));
    slides.forEach((s, n) => (s.hidden = n !== index));
    // перезапуск анимации сегмента: убрать класс, сделать reflow, добавить
    segs.forEach((s) => s.classList.remove('is-current'));
    segs.forEach((s, n) => s.classList.toggle('is-done', n < index));
    void root.offsetWidth;
    segs[index]?.classList.add('is-current');
    warm(index + 1);
    warm(index - 1);
    if (prevBtn) prevBtn.disabled = index === 0 && !prevId;
  };

  const goRubric = (id: string, start: 'first' | 'last') => {
    if (window.jrModal?.busy()) return; // идёт переход — не оставляем «хвост» в pendingStart
    pendingStart.set(id, start);
    (urlApi ?? { swap: (a: string, b: string) => window.jrModal?.swap(a, b) }).swap(dlg.id, id);
  };

  const next = () => {
    if (index < slides.length - 1) show(index + 1);
    else if (nextId) goRubric(nextId, 'first');
    else window.jrModal?.close(dlg.id); // конец ленты клиента
  };

  const prev = () => {
    if (index > 0) show(index - 1);
    else if (prevId) goRubric(prevId, 'last');
    else show(0); // первый кадр первой рубрики — перезапуск
  };

  // автопереход: CSS-анимация сегмента закончилась
  root.addEventListener('animationend', (e) => {
    if ((e.target as HTMLElement).parentElement === segs[index]) next();
  });

  // Тапы и удержание
  let holdTimer = 0;
  let held = false;
  let start: { x: number; y: number } | null = null;

  frame.addEventListener('pointerdown', (e) => {
    if ((e.target as HTMLElement).closest('[data-no-tap]')) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    held = false;
    start = { x: e.clientX, y: e.clientY };
    holdTimer = window.setTimeout(() => {
      held = true;
      setPaused('hold', true);
    }, HOLD_MS);
  });

  const release = (e: PointerEvent, cancelled: boolean) => {
    window.clearTimeout(holdTimer);
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    const moved = Math.hypot(dx, dy) > MOVE_TOLERANCE;
    const wasHeld = held;
    held = false;
    setPaused('hold', false);
    const s = start;
    start = null;
    // горизонтальный свайп — листание между рубриками клиента (как в Instagram): влево — следующая, вправо — предыдущая
    if (!cancelled && !wasHeld && Math.abs(dx) > SWIPE_MIN && Math.abs(dx) > Math.abs(dy) * 1.5) {
      const id = dx < 0 ? nextId : prevId;
      if (id) goRubric(id, 'first');
      return;
    }
    if (cancelled || wasHeld || moved) return;
    const rect = frame.getBoundingClientRect();
    if (s.x - rect.left < rect.width / 3) prev();
    else next();
  };
  frame.addEventListener('pointerup', (e) => release(e, false));
  frame.addEventListener('pointercancel', (e) => release(e, true));
  frame.addEventListener('contextmenu', (e) => {
    if (held) e.preventDefault();
  });

  // hover на сторис ставит на паузу (только мышь)
  frame.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && setPaused('hover', true));
  frame.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'mouse') setPaused('hover', false);
  });

  // скрытая вкладка — пауза автоплея
  document.addEventListener('visibilitychange', () => setPaused('hidden', document.hidden));

  root.querySelector('[data-story-next]')?.addEventListener('click', next);
  prevBtn?.addEventListener('click', prev);
  root.querySelectorAll<HTMLElement>('[data-story-go]').forEach((btn) =>
    btn.addEventListener('click', () => goRubric(btn.dataset.storyGo!, btn.dataset.dir === 'prev' ? 'last' : 'first')),
  );

  dlg.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      next();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      prev();
    }
  });

  // Соседние рубрики готовим заранее: подставляем кадры и просим браузер скачать тот кадр, с которого они откроются
  // (первый у следующей, последний у предыдущей) — переход между рубриками не «выпрыгивает» подгрузкой картинки.
  const prewarmNeighbors = () => {
    const run = () => {
      for (const [id, which] of [[nextId, 'first'], [prevId, 'last']] as const) {
        const d = id ? (document.getElementById(id) as HTMLDialogElement | null) : null;
        if (!d) continue;
        ensureViewer?.(d);
        const imgs = d.querySelectorAll<HTMLImageElement>('[data-slide] img');
        const img = which === 'first' ? imgs[0] : imgs[imgs.length - 1];
        if (img) img.loading = 'eager';
      }
    };
    if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 800 });
    else setTimeout(run, 300);
  };

  return () => {
    const how = pendingStart.get(dlg.id);
    pendingStart.delete(dlg.id);
    paused.clear();
    root.classList.remove('is-paused');
    show(how === 'last' ? slides.length - 1 : 0);
    prewarmNeighbors();
  };
}

export function initStories() {
  if (inited) return;
  inited = true;
  const dialogs = [...document.querySelectorAll<HTMLDialogElement>('dialog.story-modal')];
  if (!dialogs.length) return;
  // Ленивая инициализация: при первом наведении/фокусе/касании по хайлайту (прогрев картинок) или при открытии
  const openers = new Map<HTMLDialogElement, () => void>();
  const ensure = (dlg: HTMLDialogElement) => {
    if (!openers.has(dlg)) openers.set(dlg, initViewer(dlg));
    return openers.get(dlg)!;
  };
  ensureViewer = ensure;
  dialogs.forEach((dlg) => dlg.addEventListener('modal:open', () => ensure(dlg)()));
  const warmUp = (e: Event) => {
    const id = (e.target as HTMLElement).closest<HTMLElement>('[data-modal-open^="story-"]')?.dataset.modalOpen;
    const dlg = id ? (document.getElementById(id) as HTMLDialogElement | null) : null;
    if (dlg) ensure(dlg);
  };
  ['pointerover', 'focusin', 'touchstart'].forEach((t) => document.addEventListener(t, warmUp, { passive: true }));

  urlApi = bindModalUrl({
    param: 'story',
    dialogs,
    valueOf: (d) => d.id.replace(/^story-/, ''),
  });

  // Адрес ?story=<slug> при загрузке; модалки инициализирует Modal.astro (jrModal), ждём окончания разбора страницы
  const openFromUrl = () => requestAnimationFrame(() => urlApi?.openFromUrl());
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', openFromUrl, { once: true });
  else openFromUrl();
}
