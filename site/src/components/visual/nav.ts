// История и URL модалок «Визуала» (SEO_SPEC §1.2) + вкладки «Визуальные концепции / Продюсирование съёмок» (UI_SPEC §3.6).
// Клик по карточке проекта с URL → <dialog> + history.pushState на /practice/visual/{slug}; закрытие → назад на /practice/visual
// (если заходили напрямую — replaceState на /practice/visual). «Назад» закрывает модалку, «вперёд» открывает.
import { initModals } from '@/scripts/modal';

const BASE = '/practice/visual';

interface HState {
  vm?: string;
  direct?: boolean;
}

export function initVisualTabs() {
  const root = document.querySelector<HTMLElement>('[data-vtabs]');
  if (!root) return;
  const tabs = [...root.querySelectorAll<HTMLButtonElement>('[role=tab]')];
  const panels = [...document.querySelectorAll<HTMLElement>('[data-panel]')];

  const select = (key: string, opts: { focus?: boolean; url?: boolean } = {}) => {
    tabs.forEach((t) => {
      const on = t.dataset.tab === key;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      if (on && opts.focus) t.focus();
    });
    panels.forEach((p) => {
      const on = p.dataset.panel === key;
      if (on && p.hidden) {
        p.hidden = false;
        p.style.opacity = '0';
        void p.offsetHeight;
        p.style.opacity = '';
      } else if (!on) {
        p.hidden = true;
      }
    });
    root.dispatchEvent(new Event('vtabs:change'));
    // карусели в только что показанной вкладке пересчитают стрелки и точки
    window.dispatchEvent(new Event('resize'));
    if (opts.url !== false) {
      const u = new URL(location.href);
      if (key === 'concepts') u.searchParams.delete('tab');
      else u.searchParams.set('tab', key);
      history.replaceState(history.state, '', u);
    }
  };

  tabs.forEach((t, i) => {
    t.addEventListener('click', () => select(t.dataset.tab!));
    t.addEventListener('keydown', (e) => {
      let j = -1;
      if (e.key === 'ArrowRight') j = (i + 1) % tabs.length;
      else if (e.key === 'ArrowLeft') j = (i - 1 + tabs.length) % tabs.length;
      else if (e.key === 'Home') j = 0;
      else if (e.key === 'End') j = tabs.length - 1;
      if (j < 0) return;
      e.preventDefault();
      select(tabs[j].dataset.tab!, { focus: true });
    });
  });

  (window as unknown as { visualSelectTab?: typeof select }).visualSelectTab = select;
}

export function initVisualNav(initialSlug?: string) {
  initModals();
  const jr = window.jrModal!;
  const rootEl = document.querySelector<HTMLElement>('[data-visual-root]');
  const listTitle = rootEl?.dataset.listTitle ?? document.title;

  const byId = new Map<string, HTMLDialogElement>();
  const bySlug = new Map<string, HTMLDialogElement>();
  let silent = false;
  let expectPop = false;
  const skipClose = new WeakSet<HTMLDialogElement>();

  const open = (dlg: HTMLDialogElement) => {
    if (dlg.open) return;
    silent = true;
    try {
      jr.open(dlg.id);
    } finally {
      silent = false;
    }
  };

  document.querySelectorAll<HTMLElement>('[data-visual-modal]').forEach((el) => {
    const dlg = el.closest('dialog') as HTMLDialogElement;
    // колонка текста с прокруткой (desktop): подсказка — затемнение снизу, пока есть что листать
    const col = el.querySelector<HTMLElement>('.cm__content');
    if (col) {
      const sync = () => {
        col.classList.toggle('is-scrollable', col.scrollHeight > col.clientHeight + 2);
        col.classList.toggle('is-end', col.scrollTop + col.clientHeight >= col.scrollHeight - 2);
      };
      col.addEventListener('scroll', sync, { passive: true });
      dlg.addEventListener('modal:open', () => requestAnimationFrame(sync));
      window.addEventListener('resize', sync);
    }
    const slug = el.dataset.slug!;
    const url = el.dataset.url; // есть только у проектов с отдельным URL
    byId.set(dlg.id, dlg);
    if (!url) return;
    bySlug.set(slug, dlg);
    const pageTitle = el.dataset.pageTitle;

    dlg.addEventListener('modal:open', () => {
      if (pageTitle) document.title = pageTitle;
      if (silent) return;
      if (location.pathname !== url) history.pushState({ vm: slug } satisfies HState, '', url);
    });

    dlg.addEventListener('modal:close', () => {
      document.title = listTitle;
      if (skipClose.has(dlg)) {
        skipClose.delete(dlg);
        return;
      }
      const st = history.state as HState | null;
      if (st?.vm === slug && !st.direct) {
        expectPop = true;
        history.back();
      } else if (location.pathname === url) {
        history.replaceState({}, '', BASE);
      }
    });
  });

  // карточки: клик с модификаторами / средней кнопкой открывает ссылку как обычно
  document.querySelectorAll<HTMLAnchorElement>('a[data-modal-open]').forEach((a) => {
    a.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) e.stopPropagation();
    });
  });

  window.addEventListener('popstate', () => {
    if (expectPop) {
      expectPop = false;
      return;
    }
    const m = location.pathname.replace(/\/$/, '').match(/^\/practice\/visual\/([^/]+)$/);
    const target = m ? bySlug.get(m[1]) : undefined;
    document.querySelectorAll<HTMLDialogElement>('dialog[data-modal][open]').forEach((d) => {
      if (d === target) return;
      skipClose.add(d);
      jr.close(d.id);
    });
    if (target && !target.open) open(target);
  });

  // прямой заход на /practice/visual/{slug}: страница «Визуал» с открытым диалогом
  if (initialSlug) {
    const dlg = bySlug.get(initialSlug);
    if (dlg) {
      history.replaceState({ vm: initialSlug, direct: true } satisfies HState, '', location.href);
      open(dlg);
    }
  } else if (location.hash.startsWith('#m-')) {
    // проекты без своего URL: ссылка вида /practice/visual#m-tangens открывает диалог
    const dlg = byId.get(location.hash.slice(1));
    const tab = dlg?.querySelector<HTMLElement>('[data-visual-modal]')?.dataset.tab;
    if (dlg) {
      if (tab) (window as unknown as { visualSelectTab?: (k: string, o?: object) => void }).visualSelectTab?.(tab, { url: false });
      open(dlg);
    }
  }
}
