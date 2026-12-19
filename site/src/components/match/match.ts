// «Случится ли у нас мэтч?» — свайп как в Twinby (сценарий согласован с Юлей 2026-12-18, Figma 2512:20207).
// Колода: красная анкета (0 %) сверху, зелёная (96 %) сзади. Свайп, кнопки ✕ / ♥ / 🔥 на анкете или ←/→/↑.
// Красная анкета — мои редфлаги (сценарий изменён Юлей 2026-12-19, Figma «Мэтч · красная анкета: ✕ и ♥»):
//   красная ← (✕, не согласен) — штамп «НЕ МЭТЧ» → «Ой-ой…» (винная): «Отменить действие» и «Посмотреть другую анкету»;
//   красная → (♥, согласен, что это дичь) — штамп «МЭТЧ» → «Совпали по редфлагам» (зелёная):
//     «Оставить заявку» (форма) и «Посмотреть другую анкету»; «Посмотреть другую анкету» выводит зелёную;
//   зелёная ← — штамп «НЕ МЭТЧ» → «Эх, не судьба…» (красная), «Отменить действие» вернёт зелёную;
//   зелёная → — штамп «МЭТЧ» → «Вау, вот это мэтч!» (лиловая): «Оставить заявку» (форма) и «Переиграть ситуацию».
//   🔥 (или ↑) на любой анкете — суперлайк, как в Twinby: штамп «МЭТЧ», анкета улетает вправо → «Есть искра!» (с красной) / «Вот это огонь!» (с зелёной), оранжевая: «Оставить заявку» и «Посмотреть другую анкету» (с красной) / «Переиграть ситуацию» (с зелёной).
// Описание анкеты по клику раскрывается целиком (Figma 2407:5604 / 2407:5754): низ закреплён, текст растёт вверх.

import type { StampKind, ResultTone } from './stamps';

const reduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function collapsedHeight(btn: HTMLElement) {
  const lh = parseFloat(getComputedStyle(btn).lineHeight);
  return Math.round(lh * 3);
}

function setHint(card: HTMLElement, open: boolean) {
  const btn = card.querySelector<HTMLElement>('[data-tw-toggle]')!;
  btn.setAttribute('aria-expanded', String(open));
  const hint = card.querySelector<HTMLElement>('[data-tw-hint]');
  if (hint) hint.textContent = open ? 'Свернуть описание' : 'Показать описание полностью';
}

function toggle(card: HTMLElement) {
  const btn = card.querySelector<HTMLElement>('[data-tw-toggle]')!;
  const text = card.querySelector<HTMLElement>('[data-tw-text]')!;
  const opening = !card.classList.contains('is-open');
  const done = () => {
    btn.style.height = '';
    card.classList.remove('is-collapsing');
  };

  if (reduce()) {
    card.classList.toggle('is-open', opening);
    setHint(card, opening);
    return;
  }

  const from = btn.offsetHeight;
  if (opening) {
    card.classList.add('is-open');
    card.classList.remove('is-collapsing');
  } else {
    card.classList.remove('is-open');
    card.classList.add('is-collapsing');
  }
  const to = opening ? text.scrollHeight : collapsedHeight(btn);
  btn.style.height = `${from}px`;
  void btn.offsetHeight; // reflow — старт перехода с текущей высоты
  btn.style.height = `${to}px`;
  setHint(card, opening);

  const onEnd = (e: TransitionEvent) => {
    if (e.target !== btn || e.propertyName !== 'height') return;
    btn.removeEventListener('transitionend', onEnd);
    done();
  };
  btn.addEventListener('transitionend', onEnd);
  window.setTimeout(done, 700); // страховка, если transitionend не пришёл
}

export function initMatch() {
  document.querySelectorAll<HTMLElement>('[data-match]').forEach((root) => {
    if (root.dataset.ready) return;
    root.dataset.ready = '1';
    initDeck(root);
  });
  document.querySelectorAll<HTMLElement>('[data-tw]').forEach((card) => {
    if (card.dataset.ready) return;
    card.dataset.ready = '1';
    card.querySelector('[data-tw-toggle]')?.addEventListener('click', () => toggle(card));
  });
}

type Card = 'no' | 'yes';
type Dir = 'left' | 'right' | 'up';
/** start — красная сверху, зелёная сзади; yes — одна зелёная; wine / orange / lilac / sage / spark / fire — карточка-ответ */
type Phase = 'start' | 'yes' | ResultTone;

const FRONT: Partial<Record<Phase, Card>> = { start: 'no', yes: 'yes' };
const STAMP_MS = 650; // штамп держится ~0,6 с, потом анкета улетает

function initDeck(root: HTMLElement) {
  const deck = root.querySelector<HTMLElement>('[data-deck]')!;
  const slots = {
    no: deck.querySelector<HTMLElement>('[data-slot="no"]')!,
    yes: deck.querySelector<HTMLElement>('[data-slot="yes"]')!,
  };
  const results = Object.fromEntries(
    [...deck.querySelectorAll<HTMLElement>('[data-result]')].map((el) => [el.dataset.result, el]),
  ) as Record<ResultTone, HTMLElement>;
  const stamps = Object.fromEntries(
    [...deck.querySelectorAll<HTMLElement>('[data-stamp]')].map((el) => [el.dataset.stamp, el]),
  ) as Record<StampKind, HTMLElement>;
  const status = root.querySelector<HTMLElement>('[data-match-status]')!;
  let phase: Phase = 'start';
  let busy = false;
  /** Перетаскивание: старт, смещение, скорость по X за последние движения (px/мс) */
  let drag: { id: number; x: number; y: number; dx: number; moved: boolean; lastX: number; lastT: number; vx: number } | null = null;
  let suppressClick = 0;
  let nudge: Animation | undefined;
  let lastDir: Dir = 'left'; // куда улетела анкета перед карточкой-ответом — оттуда она вернётся по «Отменить действие»

  const front = () => FRONT[phase];
  const width = () => deck.offsetWidth;
  const hadFocus = () => root.contains(document.activeElement) && document.activeElement !== document.body;
  const wait = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));
  const settle = (a: Animation) => a.finished.catch(() => undefined);

  function render(next: Phase) {
    phase = next;
    root.dataset.state = next;
    slots.no.dataset.pos = next === 'start' ? 'front' : 'gone';
    slots.yes.dataset.pos = next === 'yes' ? 'front' : next === 'start' || next === 'wine' || next === 'sage' || next === 'spark' ? 'back' : 'gone';
    for (const card of ['no', 'yes'] as Card[]) {
      slots[card].querySelector<HTMLElement>('[data-tw]')!.inert = slots[card].dataset.pos !== 'front';
    }
    for (const [tone, el] of Object.entries(results)) el.hidden = tone !== next;
  }

  function focusFront() {
    const card = front();
    if (card) slots[card].querySelector<HTMLElement>('[data-choose="left"]')?.focus({ preventScroll: true });
  }

  function clearInline(slot: HTMLElement) {
    slot.classList.remove('dragging');
    slot.style.removeProperty('translate');
    slot.style.removeProperty('rotate');
  }

  /** Улёт анкеты в сторону выбора с текущего смещения. */
  async function flyOut(slot: HTMLElement, dir: Dir, from: number) {
    const sign = dir === 'right' ? 1 : -1;
    clearInline(slot);
    if (reduce()) return;
    const w = width();
    const a = slot.animate([
      { translate: `${from}px 0`, rotate: `${from / 14}deg`, opacity: 1 },
      { translate: `${sign * w * 1.3}px ${w * 0.08}px`, rotate: `${sign * 22}deg`, opacity: 0 },
    ], { duration: from ? 340 : 440, easing: 'cubic-bezier(.4, 0, .7, 1)', fill: 'forwards' });
    await settle(a);
    slot.dataset.pos = 'gone';
    a.cancel();
  }

  /** Возврат анкеты с той стороны, куда она улетела. */
  function flyIn(slot: HTMLElement, dir: Dir) {
    if (reduce()) return;
    const sign = dir === 'right' ? 1 : -1;
    const w = width();
    slot.animate([
      { translate: `${sign * w * 1.1}px ${w * 0.06}px`, rotate: `${sign * 18}deg`, opacity: 0 },
      { translate: '0 0', rotate: '0deg', opacity: 1 },
    ], { duration: 460, easing: 'cubic-bezier(.22, .74, .24, 1)' });
  }

  function showStamp(kind: StampKind) {
    const el = stamps[kind];
    el.classList.add('is-on');
    if (!reduce()) {
      el.animate([
        { opacity: 0, scale: 1.35 },
        { opacity: 1, scale: 0.96, offset: 0.65 },
        { opacity: 1, scale: 1 },
      ], { duration: 360, easing: 'cubic-bezier(.3, .7, .4, 1)' });
    }
  }

  function hideStamp(kind: StampKind) {
    const el = stamps[kind];
    if (reduce()) return el.classList.remove('is-on');
    el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: 'ease-out' }).onfinish = () => el.classList.remove('is-on');
  }

  function showResult(tone: ResultTone, focus: boolean) {
    render(tone);
    const el = results[tone];
    if (!reduce()) {
      el.animate([
        { opacity: 0, scale: 0.92 },
        { opacity: 1, scale: 1 },
      ], { duration: 380, easing: 'cubic-bezier(.22, .74, .24, 1)' });
    }
    status.textContent = `${el.querySelector('h3')?.textContent ?? ''} ${el.querySelector('p')?.textContent ?? ''}`;
    if (focus) el.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
  }

  /** Выбор на верхней анкете. from — смещение пальца, с которого продолжить движение. */
  async function decide(dir: Dir, from = 0) {
    const card = front();
    if (!card || busy) return;
    busy = true;
    nudge?.cancel();
    const focus = hadFocus();
    const slot = slots[card];

    // ♥ — «МЭТЧ», ✕ — «НЕ МЭТЧ»; на красной анкете ♥ значит «согласен с моими редфлагами».
    // 🔥 суперлайк — как ♥: штамп «МЭТЧ» и улёт вправо (правка Юли 2026-12-19: улёт вверх не понравился),
    // но ответ свой: «Есть искра!» (с красной) / «Вот это огонь!» (с зелёной).
    const side = dir === 'left' ? 'left' : 'right';
    const kind: StampKind = side === 'right' ? 'match' : 'nope';
    const tone: ResultTone =
      dir === 'up' ? (card === 'no' ? 'spark' : 'fire')
      : card === 'no' ? (dir === 'left' ? 'wine' : 'sage')
      : dir === 'left' ? 'orange' : 'lilac';
    lastDir = side;
    clearInline(slot);
    if (from && !reduce()) {
      slot.animate([
        { translate: `${from}px 0`, rotate: `${from / 14}deg` },
        { translate: '0 0', rotate: '0deg' },
      ], { duration: 240, easing: 'cubic-bezier(.22, .74, .24, 1)' });
    }
    showStamp(kind);
    await wait(STAMP_MS);
    hideStamp(kind);
    await flyOut(slot, side, 0);
    showResult(tone, focus);
    busy = false;
  }

  /** «Отменить действие»: вернуть анкету, с которой ушли на ответ. */
  async function undo() {
    if (busy || (phase !== 'wine' && phase !== 'orange')) return;
    busy = true;
    const focus = hadFocus();
    const back = phase === 'wine' ? 'start' : 'yes';
    const dir = lastDir;
    const el = results[phase];
    if (!reduce()) await settle(el.animate([{ opacity: 1, scale: 1 }, { opacity: 0, scale: 0.94 }], { duration: 200, easing: 'ease-in' }));
    render(back);
    flyIn(slots[FRONT[back]!], dir);
    status.textContent = 'Анкета вернулась';
    if (focus) focusFront();
    busy = false;
  }

  /** «Посмотреть другую анкету» (с ответов на красную): вперёд выходит зелёная. */
  async function next() {
    if (busy || (phase !== 'wine' && phase !== 'sage' && phase !== 'spark')) return;
    busy = true;
    const focus = hadFocus();
    const el = results[phase];
    if (!reduce()) await settle(el.animate([{ opacity: 1, scale: 1 }, { opacity: 0, scale: 0.94 }], { duration: 200, easing: 'ease-in' }));
    render('yes');
    status.textContent = 'Следующая анкета: Юля, SMM — скорее да, 96 %';
    if (focus) focusFront();
    busy = false;
  }

  /** «Переиграть ситуацию»: колода с начала. */
  async function restart() {
    if (busy) return;
    busy = true;
    const focus = hadFocus();
    const el = results[phase as ResultTone];
    if (el && !reduce()) await settle(el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'ease-in' }));
    render('start');
    if (!reduce()) {
      slots.no.animate([
        { opacity: 0, translate: '0 24px', scale: 0.94 },
        { opacity: 1, translate: '0 0', scale: 1 },
      ], { duration: 420, easing: 'cubic-bezier(.22, .74, .24, 1)' });
    }
    status.textContent = 'Колода сначала: Юля, SMM — скорее нет, 0 %';
    if (focus) focusFront();
    busy = false;
  }

  // ── Кнопки ✕ / ♥, ответы, клавиатура ──
  root.addEventListener('click', (event) => {
    const target = event.target as Element;
    const choose = target.closest<HTMLElement>('[data-choose]');
    if (choose) return void decide(choose.dataset.choose as Dir);
    if (target.closest('[data-undo]')) return void undo();
    if (target.closest('[data-restart]')) return void restart();
    if (target.closest('[data-next]')) return void next();
  });
  root.addEventListener('keydown', (event) => {
    const keys: Record<string, Dir> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up' };
    if (!keys[event.key] || !front()) return;
    if ((event.target as Element).closest('input, textarea, select')) return;
    event.preventDefault();
    decide(keys[event.key]);
  });

  // ── Перетаскивание верхней анкеты ──
  // Чувствительность (правка Юли 2026-12-19: «листаются туго», у подруги на iPhone не листались совсем):
  // жест захватывается после 6 px, если он скорее горизонтальный; порог — 22 % ширины анкеты или быстрый взмах
  // (> 0,35 px/мс в ту же сторону и > 24 px). На iOS прокрутка страницы перехватывала диагональный свайп
  // (pointercancel) — теперь, когда жест наш, touchmove гасит прокрутку.
  const threshold = () => width() * 0.22;
  const START = 6;
  const horizontal = (dx: number, dy: number) => Math.abs(dy) <= Math.abs(dx) * 1.25;

  deck.addEventListener('pointerdown', (event) => {
    const card = front();
    if (!event.isPrimary || event.button !== 0 || busy || !card) return;
    if (!slots[card].contains(event.target as Node)) return;
    nudge?.cancel();
    const now = performance.now();
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, dx: 0, moved: false, lastX: event.clientX, lastT: now, vx: 0 };
  });
  deck.addEventListener('pointermove', (event) => {
    const card = front();
    if (!drag || drag.id !== event.pointerId || !card) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    const slot = slots[card];
    if (!drag.moved) {
      if (Math.hypot(dx, dy) < START) return;
      if (!horizontal(dx, dy)) { drag = null; return; } // вертикальный жест — прокрутка страницы
      drag.moved = true;
      try { slot.setPointerCapture(event.pointerId); } catch { /* указатель уже отпущен */ }
      slot.classList.add('dragging');
    }
    const now = performance.now();
    const dt = now - drag.lastT;
    if (dt > 0) drag.vx = 0.7 * ((event.clientX - drag.lastX) / dt) + 0.3 * drag.vx;
    drag.lastX = event.clientX;
    drag.lastT = now;
    drag.dx = dx;
    slot.style.translate = `${dx}px ${Math.max(-16, Math.min(16, dy * 0.12))}px`;
    slot.style.rotate = `${Math.max(-14, Math.min(14, dx / 14))}deg`;
  });
  deck.addEventListener('dragstart', (event) => event.preventDefault()); // фото не утаскиваются мышью вместо свайпа
  // iOS: пока жест горизонтальный и он наш — страница не прокручивается (иначе браузер шлёт pointercancel)
  deck.addEventListener('touchmove', (event) => {
    if (!drag || event.touches.length !== 1) return;
    const touch = event.touches[0];
    const dx = touch.clientX - drag.x;
    const dy = touch.clientY - drag.y;
    if (drag.moved || (Math.hypot(dx, dy) >= START && horizontal(dx, dy))) event.preventDefault();
  }, { passive: false });

  function finish(event: PointerEvent) {
    if (!drag || drag.id !== event.pointerId) return;
    const { dx, moved, lastT } = drag;
    const vx = performance.now() - lastT > 120 ? 0 : drag.vx; // остановили палец перед отпусканием — взмаха нет
    drag = null;
    const card = front();
    if (!moved || !card) return;
    suppressClick = performance.now() + 400; // клик после перетаскивания не раскрывает описание
    const slot = slots[card];
    const fling = Math.abs(vx) > 0.35 && Math.sign(vx) === Math.sign(dx) && Math.abs(dx) > 24;
    if (Math.abs(dx) > threshold() || fling) {
      decide(dx > 0 ? 'right' : 'left', dx);
      return;
    }
    // не дотянули — пружиной на место
    clearInline(slot);
    if (!reduce()) {
      slot.animate([
        { translate: `${dx}px 0`, rotate: `${dx / 14}deg` },
        { translate: `${-dx * 0.06}px 0`, rotate: `${-dx / 300}deg`, offset: 0.7 },
        { translate: '0 0', rotate: '0deg' },
      ], { duration: 420, easing: 'ease-out' });
    }
  }
  deck.addEventListener('pointerup', finish);
  deck.addEventListener('pointercancel', finish);
  // На телефоне палец сразу неявно захвачен фото под ним; наш setPointerCapture на анкету снимает этот захват,
  // и фото получает lostpointercapture — это не конец жеста. Конец — только когда захват теряет сама анкета.
  deck.addEventListener('lostpointercapture', (event) => {
    const card = front();
    if (card && event.target === slots[card]) finish(event);
  });
  deck.addEventListener('click', (event) => {
    if (performance.now() < suppressClick) event.stopPropagation();
  }, true);

  // Подсказка: верхняя анкета один раз чуть качнётся, когда блок появится на экране (desktop).
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    observer.disconnect();
    if (reduce() || innerWidth < 900 || drag || busy || phase !== 'start') return;
    nudge = slots.no.animate([
      { translate: '0px', rotate: '0deg' },
      { translate: '-34px', rotate: '-2deg' },
      { translate: '0px', rotate: '0deg' },
    ], { delay: 350, duration: 720, easing: 'ease-in-out' });
  }, { threshold: .55 });
  observer.observe(deck);

  render('start');
}
