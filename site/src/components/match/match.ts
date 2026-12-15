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
  document.querySelectorAll<HTMLElement>('[data-tw]').forEach((card) => {
    if (card.dataset.ready) return;
    card.dataset.ready = '1';
    card.querySelector('[data-tw-toggle]')?.addEventListener('click', () => toggle(card));
  });
}
