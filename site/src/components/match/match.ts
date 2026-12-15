// «Случится ли у нас мэтч?» — карточки-анкеты (TwinbyCard): клик по описанию раскрывает текст целиком.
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
    initDeck(root);
  });
  document.querySelectorAll<HTMLElement>('[data-tw]').forEach((card) => {
    if (card.dataset.ready) return;
    card.dataset.ready = '1';
    card.querySelector('[data-tw-toggle]')?.addEventListener('click', () => toggle(card));
  });
}

function initDeck(root: HTMLElement) {
  const deck = root.querySelector<HTMLElement>('[data-deck]')!;
  const slots = [...deck.querySelectorAll<HTMLElement>('[data-slot]')];
  const selectors = [...root.querySelectorAll<HTMLButtonElement>('[data-select]')];
  const hint = root.querySelector<HTMLButtonElement>('[data-flip]')!;
  const direction = hint.querySelector<HTMLElement>('[data-direction]')!;
  const status = root.querySelector<HTMLElement>('[data-match-status]')!;
  let current = 0;
  let drag: { id: number; x: number; target: HTMLElement; dx: number } | null = null;
  let nudge: Animation | undefined;
  let suppressClick = false;
  let glowTimer = 0;

  function select(index: number) {
    nudge?.cancel();
    if (index === current) return;
    const previous = slots[current];
    const hadFocus = previous.contains(document.activeElement);
    current = index;
    root.dataset.current = String(current);
    slots.forEach((slot, i) => {
      slot.querySelector<HTMLElement>('[data-tw]')!.inert = i !== current;
      selectors[i].setAttribute('aria-pressed', String(i === current));
    });
    direction.textContent = current ? 'Потяни вправо' : 'Потяни влево';
    hint.setAttribute('aria-label', current ? 'Показать первую анкету, 0 %' : 'Показать вторую анкету, 96 %');
    status.textContent = selectors[current].getAttribute('aria-label')!;
    if (hadFocus) slots[current].querySelector<HTMLButtonElement>('[data-tw-toggle]')?.focus({ preventScroll: true });
  }

  slots[1].querySelector<HTMLElement>('[data-tw]')!.inert = true;
  selectors.forEach((button, i) => button.addEventListener('click', () => select(i)));
  hint.addEventListener('click', () => select(1 - current));
  root.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    select(event.key === 'ArrowRight' ? 1 : 0);
    if (selectors.includes(event.target as HTMLButtonElement)) selectors[current].focus({ preventScroll: true });
  });

  // Сохраняем адресата тапа и отслеживаем быстрые свайпы за границей колоды.
  deck.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    nudge?.cancel();
    suppressClick = false;
    const target = (event.target as Element).closest('button, [data-slot]') ?? deck;
    target.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, x: event.clientX, dx: 0, target: slots[current] };
  });
  deck.addEventListener('pointermove', (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    if (!suppressClick && Math.abs(dx) < 6) return;
    suppressClick = true;
    const limit = drag.target.offsetWidth * .65;
    drag.dx = Math.max(-limit, Math.min(limit, dx)) * ((current ? dx > 0 : dx < 0) ? 1 : .22);
    drag.target.classList.add('dragging');
    drag.target.style.translate = drag.dx + 'px';
    drag.target.style.rotate = drag.dx / 20 + 'deg';
    // подсветка сердца: полная яркость на пороге смены карточки (15 % ширины)
    drag.target.style.setProperty('--tw-glow', String(Math.min(1, Math.abs(drag.dx) / (drag.target.offsetWidth * .15))));
  });

  function finish(event: PointerEvent) {
    if (!drag || drag.id !== event.pointerId) return;
    const { target, dx } = drag;
    drag = null;
    const change = event.type === 'pointerup' && (current ? dx : -dx) > target.offsetWidth * .15;
    target.classList.remove('dragging');
    target.style.removeProperty('translate');
    target.style.removeProperty('rotate');
    // свайп засчитан — сердце коротко вспыхивает и гаснет; отменён — просто гаснет
    window.clearTimeout(glowTimer);
    if (change) {
      target.style.setProperty('--tw-glow', '1');
      glowTimer = window.setTimeout(() => target.style.removeProperty('--tw-glow'), 280);
    } else {
      target.style.removeProperty('--tw-glow');
    }
    if (change) select(1 - current);
    if (dx && !reduce()) {
      target.animate([
        { translate: dx + 'px', rotate: dx / 20 + 'deg' },
        { translate: '0px', rotate: '0deg' },
      ], { duration: change ? 450 : 240, easing: 'ease-out' });
    }
  }
  deck.addEventListener('pointerup', finish);
  deck.addEventListener('pointercancel', finish);
  deck.addEventListener('lostpointercapture', finish);
  deck.addEventListener('click', (event) => {
    if (suppressClick && event.detail) {
      event.stopPropagation();
      suppressClick = false;
    } else if (slots[1 - current].contains(event.target as Node)) {
      select(1 - current);
    }
  }, true);

  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    observer.disconnect();
    if (reduce() || innerWidth < 900 || drag || current) return;
    nudge = slots[0].animate([
      { translate: '0px', rotate: '0deg' },
      { translate: '-34px', rotate: '-2deg' },
      { translate: '0px', rotate: '0deg' },
    ], { delay: 350, duration: 720, easing: 'ease-in-out' });
  }, { threshold: .55 });
  observer.observe(deck);
}
