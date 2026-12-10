// Модалки постов (UI_SPEC §3.3, §3.9): слайды (стрелки, точки, клик по фото — вперёд, свайп, ←/→),
// соседние посты клиента без закрытия (стрелки по краям экрана, Shift+←/→) — jrModal.swap, адрес ?post=<id>.
import { prefersReducedMotion } from '@/scripts/motion';
import { bindModalUrl } from './url-state';

let urlApi: ReturnType<typeof bindModalUrl> | null = null;
let inited = false;

function initPost(dlg: HTMLDialogElement) {
  const root = dlg.querySelector<HTMLElement>('[data-post]')!;
  const viewport = root.querySelector<HTMLElement>('[data-pm-viewport]')!;
  // слайды лежат в <template> — подставляем при первом наведении/открытии
  const tpl = viewport.querySelector<HTMLTemplateElement>('template[data-slides]')!;
  viewport.querySelector('.pm__track')!.append(tpl.content.cloneNode(true));
  tpl.remove();
  const slides = [...root.querySelectorAll<HTMLElement>('[data-slide]')];
  const prev = root.querySelector<HTMLButtonElement>('[data-pm-prev]')!;
  const next = root.querySelector<HTMLButtonElement>('[data-pm-next]')!;
  const dots = [...root.querySelectorAll<HTMLElement>('.pm__dot')];
  let index = 0;

  const update = () => {
    prev.hidden = index === 0;
    next.hidden = index === slides.length - 1;
    dots.forEach((d, i) => d.classList.toggle('is-active', i === index));
  };

  const go = (i: number, smooth = true) => {
    index = Math.max(0, Math.min(slides.length - 1, i));
    viewport.scrollTo({ left: index * viewport.clientWidth, behavior: smooth && !prefersReducedMotion() ? 'smooth' : 'auto' });
    update();
    // следующий слайд подгружаем заранее
    slides[index + 1]?.querySelectorAll<HTMLImageElement>('img').forEach((img) => (img.loading = 'eager'));
  };

  prev.addEventListener('click', () => go(index - 1));
  next.addEventListener('click', () => go(index + 1));
  // клик по фото — вперёд (на последнем слайде остаёмся)
  viewport.addEventListener('click', () => {
    if (index < slides.length - 1) go(index + 1);
  });

  // свайп / тачпад: индекс — по положению прокрутки
  let t = 0;
  viewport.addEventListener(
    'scroll',
    () => {
      window.clearTimeout(t);
      t = window.setTimeout(() => {
        const i = Math.round(viewport.scrollLeft / viewport.clientWidth);
        if (i !== index) {
          index = i;
          update();
        }
      }, 80);
    },
    { passive: true },
  );

  const nav = (dir: 'prev' | 'next') => {
    const to = root.dataset[dir === 'prev' ? 'prevId' : 'nextId'];
    if (to) (urlApi ?? { swap: (a: string, b: string) => window.jrModal?.swap(a, b) }).swap(dlg.id, to);
  };
  root.querySelectorAll<HTMLElement>('[data-pm-nav]').forEach((b) => b.addEventListener('click', () => nav(b.dataset.pmNav as 'prev' | 'next')));

  dlg.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const dir = e.key === 'ArrowLeft' ? 'prev' : 'next';
    if (e.shiftKey) nav(dir);
    else go(index + (dir === 'prev' ? -1 : 1));
  });

  update();
  return () => {
    viewport.scrollTo({ left: 0, behavior: 'auto' });
    index = 0;
    update();
  };
}

export function initPosts() {
  if (inited) return;
  inited = true;
  const dialogs = [...document.querySelectorAll<HTMLDialogElement>('dialog.post-modal')];
  if (!dialogs.length) return;
  const openers = new Map<HTMLDialogElement, () => void>();
  const ensure = (dlg: HTMLDialogElement) => {
    if (!openers.has(dlg)) openers.set(dlg, initPost(dlg));
    return openers.get(dlg)!;
  };
  // Соседние посты готовим заранее (кадры + загрузка первого слайда), чтобы переход между ними не ждал картинку
  const prewarmNeighbors = (dlg: HTMLDialogElement) => {
    const post = dlg.querySelector<HTMLElement>('[data-post]');
    const run = () => {
      for (const id of [post?.dataset.prevId, post?.dataset.nextId]) {
        const d = id ? (document.getElementById(id) as HTMLDialogElement | null) : null;
        if (!d) continue;
        ensure(d);
        const img = d.querySelector<HTMLImageElement>('.pm__slide img');
        if (img) img.loading = 'eager';
      }
    };
    if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 800 });
    else setTimeout(run, 300);
  };
  dialogs.forEach((dlg) =>
    dlg.addEventListener('modal:open', () => {
      ensure(dlg)();
      prewarmNeighbors(dlg);
    }),
  );
  const warmUp = (e: Event) => {
    const id = (e.target as HTMLElement).closest<HTMLElement>('[data-modal-open^="post-"]')?.dataset.modalOpen;
    const dlg = id ? (document.getElementById(id) as HTMLDialogElement | null) : null;
    if (dlg) ensure(dlg);
  };
  ['pointerover', 'focusin', 'touchstart'].forEach((t) => document.addEventListener(t, warmUp, { passive: true }));

  urlApi = bindModalUrl({
    param: 'post',
    dialogs,
    valueOf: (d) => d.id.replace(/^post-/, ''),
  });

  const openFromUrl = () => requestAnimationFrame(() => urlApi?.openFromUrl());
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', openFromUrl, { once: true });
  else openFromUrl();
}
