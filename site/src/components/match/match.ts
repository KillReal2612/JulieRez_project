import { CHOICE_LABEL, EXPECTED, REACTIONS, summary, type CardKey, type Dir } from './reactions';

// «Случится ли у нас мэтч?» — карточки-анкеты (TwinbyCard): клик по описанию раскрывает текст целиком.
// Колода со свайпами в обе стороны, реакциями и итогом — initDeck ниже (ТЗ Юли 2026-12-18).
// Figma: Описание = Свёрнуто ↔ Раскрыто (2407:5604 / 2407:5754). Низ анкеты закреплён — текст растёт вверх.
// Анимация: высота кнопки-описания 3 строки ↔ весь текст (CSS transition, --tw-dur), тень снизу — кроссфейд.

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
    initVariants(root);
    initDeck(root);
  });
  document.querySelectorAll<HTMLElement>('[data-tw]').forEach((card) => {
    if (card.dataset.ready) return;
    card.dataset.ready = '1';
    card.querySelector('[data-tw-toggle]')?.addEventListener('click', () => toggle(card));
  });
}

/** Варианты на согласование: ?match=a|b|c, переключатель виден в dev или при ?match. Удалить после выбора. */
function initVariants(root: HTMLElement) {
  const param = new URLSearchParams(location.search).get('match');
  const panel = root.querySelector<HTMLElement>('[data-variant-switch]');
  const set = (v: string) => {
    root.dataset.variant = v;
    panel?.querySelectorAll<HTMLButtonElement>('[data-set-variant]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.setVariant === v)));
  };
  set(param && /^[abc]$/.test(param) ? param : 'a');
  if (!panel || !(import.meta.env.DEV || param)) return;
  panel.hidden = false;
  panel.addEventListener('click', (event) => {
    const v = (event.target as Element).closest<HTMLButtonElement>('[data-set-variant]')?.dataset.setVariant;
    if (!v) return;
    set(v);
    const url = new URL(location.href);
    url.searchParams.set('match', v);
    history.replaceState(history.state, '', url);
  });
}

/**
 * Колода из двух анкет. Шаг 0 — «Не мой формат» (0 %), шаг 1 — «Мой формат» (96 %).
 * Свайп или кнопка → карточка улетает, на её месте реакция; после второй — итог и «Обсудить задачу».
 */
function initDeck(root: HTMLElement) {
  const deck = root.querySelector<HTMLElement>('[data-deck]')!;
  const slots = [...deck.querySelectorAll<HTMLElement>('[data-slot]')];
  const keys = slots.map((s) => s.dataset.card as CardKey);
  const result = deck.querySelector<HTMLElement>('[data-result]')!;
  const q = <T extends HTMLElement>(sel: string) => result.querySelector<T>(sel)!;
  const status = root.querySelector<HTMLElement>('[data-match-status]')!;
  const counter = root.querySelector<HTMLElement>('[data-counter]')!;
  const choices: (Dir | null)[] = keys.map(() => null);
  let step = 0;
  let busy = false;
  let drag: { id: number; x: number; y: number; dx: number; moved: boolean; t: number } | null = null;
  let suppressClick = 0;

  const top = () => slots[step];
  const setDrag = (value: number) => root.style.setProperty('--drag', value.toFixed(3));

  /** Раскладка карточек: верхняя, следующая позади, пройденные скрыты. */
  function layout() {
    slots.forEach((slot, i) => {
      slot.classList.toggle('is-top', i === step && root.dataset.phase === 'card');
      slot.classList.toggle('is-next', i === step + 1);
      slot.classList.toggle('is-gone', i < step || (i === step && root.dataset.phase === 'result'));
      slot.querySelector<HTMLElement>('[data-tw]')!.inert = !(i === step && root.dataset.phase === 'card');
    });
    root.dataset.step = String(step);
    counter.textContent = `${Math.min(step + 1, keys.length)} из ${keys.length}`;
  }

  function showResult() {
    const key = keys[step];
    const dir = choices[step]!;
    const reaction = REACTIONS[key][dir];
    const last = step === keys.length - 1;
    root.dataset.phase = 'result';
    result.dataset.tone = reaction.tone;
    result.dataset.heart = reaction.heart;
    q('[data-result-label]').textContent = `Ваш выбор: ${CHOICE_LABEL[dir]}`;
    q('[data-result-title]').textContent = reaction.title;
    q('[data-result-text]').textContent = reaction.text;
    const summaryEl = q('[data-result-summary]');
    summaryEl.hidden = !last;
    if (last) {
      const matches = choices.filter((c, i) => c === EXPECTED[keys[i]]).length;
      summaryEl.textContent = summary(matches, keys.length);
    }
    q('[data-next]').hidden = last;
    // «Изменить выбор» — только когда на «Мой формат» ответили «Не мэтч» (макет Юли, стр. 8)
    q('[data-change]').hidden = !(last && key === 'yes' && dir === 'left');
    q('[data-discuss]').hidden = !last;
    q('[data-restart]').hidden = !last;
    result.hidden = false;
    result.classList.remove('is-in');
    void result.offsetWidth;
    if (!reduce()) result.classList.add('is-in');
    layout();
    status.textContent = `${reaction.title} ${reaction.text}${last ? '. ' + summaryEl.textContent : ''}`;
    result.focus({ preventScroll: true });
  }

  function hideResult() {
    result.hidden = true;
    result.classList.remove('is-in');
    root.dataset.phase = 'card';
  }

  /** Выбор: карточка улетает в сторону выбора, затем реакция. from — смещение, с которого продолжить полёт. */
  function decide(dir: Dir, from = 0) {
    if (busy || root.dataset.phase !== 'card') return;
    busy = true;
    choices[step] = dir;
    const card = top();
    const sign = dir === 'right' ? 1 : -1;
    setDrag(sign);
    const done = () => {
      card.style.removeProperty('translate');
      card.style.removeProperty('rotate');
      card.classList.remove('dragging');
      root.classList.remove('is-dragging');
      setDrag(0);
      busy = false;
      showResult();
    };
    if (reduce()) return done();
    const width = deck.offsetWidth;
    card.classList.add('dragging');
    const fly = card.animate([
      { translate: `${from}px 0`, rotate: `${from / 18}deg` },
      { translate: `${sign * width * 1.1}px ${width * 0.06}px`, rotate: `${sign * 24}deg`, opacity: 0 },
    ], { duration: from ? 320 : 480, easing: 'cubic-bezier(.4,.0,.6,1)', fill: 'forwards' });
    fly.onfinish = () => { fly.cancel(); done(); };
  }

  function next() {
    if (step >= keys.length - 1) return;
    hideResult();
    step++;
    layout();
    focusTop();
    status.textContent = `Карточка ${step + 1} из ${keys.length}`;
  }

  /** «Изменить выбор»: вернуть последнюю карточку. */
  function change() {
    choices[step] = null;
    hideResult();
    layout();
    bounceIn();
    focusTop();
  }

  function restart() {
    choices.fill(null);
    step = 0;
    hideResult();
    layout();
    bounceIn();
    focusTop();
    status.textContent = `Карточка 1 из ${keys.length}`;
  }

  function bounceIn() {
    if (reduce()) return;
    top().animate([{ opacity: 0, transform: 'translate(var(--x), calc(var(--y) + 24px)) scale(.94)' }, { opacity: 1 }], { duration: 380, easing: 'ease-out' });
  }

  function focusTop() {
    if (root.contains(document.activeElement)) root.querySelector<HTMLButtonElement>('.match__ctl:not([hidden]) [data-choose]')?.focus({ preventScroll: true });
  }

  // ── Кнопки с сердцами, реакция, клавиатура ──
  root.querySelectorAll<HTMLButtonElement>('[data-choose]').forEach((b) => b.addEventListener('click', () => decide(b.dataset.choose as Dir)));
  q('[data-next]').addEventListener('click', next);
  q('[data-change]').addEventListener('click', change);
  q('[data-restart]').addEventListener('click', restart);
  root.addEventListener('keydown', (event) => {
    if ((event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') || root.dataset.phase !== 'card') return;
    if ((event.target as Element).closest('input, textarea, select')) return;
    event.preventDefault();
    decide(event.key === 'ArrowRight' ? 'right' : 'left');
  });

  // ── Перетаскивание верхней карточки ──
  deck.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0 || busy || root.dataset.phase !== 'card') return;
    if (!top().contains(event.target as Node)) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, dx: 0, moved: false, t: performance.now() };
  });
  deck.addEventListener('pointermove', (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.moved) {
      if (Math.abs(dx) < 8) return;
      if (Math.abs(dy) > Math.abs(dx)) { drag = null; return; } // вертикальный жест — прокрутка страницы
      drag.moved = true;
      top().setPointerCapture(event.pointerId);
      top().classList.add('dragging');
      root.classList.add('is-dragging');
    }
    drag.dx = dx;
    const card = top();
    card.style.translate = `${dx}px ${Math.max(-20, Math.min(20, dy * 0.15))}px`;
    card.style.rotate = `${dx / 18}deg`;
    setDrag(Math.max(-1, Math.min(1, dx / threshold())));
  });

  const threshold = () => top().offsetWidth * 0.3;

  function finish(event: PointerEvent) {
    if (!drag || drag.id !== event.pointerId) return;
    const { dx, moved, t } = drag;
    drag = null;
    if (!moved) return;
    suppressClick = performance.now() + 400; // клик после перетаскивания не раскрывает описание
    const card = top();
    const fast = Math.abs(dx) / Math.max(1, performance.now() - t) > 0.6 && Math.abs(dx) > 40;
    if (event.type === 'pointerup' && (Math.abs(dx) > threshold() || fast)) {
      card.style.removeProperty('translate');
      card.style.removeProperty('rotate');
      decide(dx > 0 ? 'right' : 'left', dx);
      return;
    }
    // недостаточно — пружиной на место
    card.classList.remove('dragging');
    root.classList.remove('is-dragging');
    card.style.removeProperty('translate');
    card.style.removeProperty('rotate');
    setDrag(0);
    if (!reduce()) {
      card.animate([
        { translate: `${dx}px 0`, rotate: `${dx / 18}deg` },
        { translate: `${-dx * 0.06}px 0`, rotate: `${-dx / 300}deg`, offset: 0.7 },
        { translate: '0 0', rotate: '0deg' },
      ], { duration: 420, easing: 'ease-out' });
    }
  }
  deck.addEventListener('pointerup', finish);
  deck.addEventListener('pointercancel', finish);
  deck.addEventListener('click', (event) => {
    if (performance.now() < suppressClick) event.stopPropagation();
  }, true);

  layout();
}
