// Мэтч «Случится ли у нас мэтч?» — UI_SPEC §3.10. Только свайп-механика.
//  · Карточка: drag по X с поворотом пропорционально смещению (до ±12°); порог 120 px или скорость > 0,5 px/мс →
//    улёт в сторону + смена состояния («решение принято» ⇄ «нейтрально»); иначе возврат пружиной.
//  · Клавиатура: карточка в фокусе, ←/→ = свайп влево/вправо.
//  · Mobile/tablet (< 1200): таблетки «Скорее нет/да» раскрывают карточку (тап или drag), тап по «?» / Esc — сворачивает.
//  · reduced-motion: мгновенная смена состояния, без улёта и пружины.
import { prefersReducedMotion } from '@/scripts/motion';

type MatchState = 'idle' | 'nope' | 'like';

const DESKTOP = '(min-width: 1200px)';
const SWIPE_DISTANCE = 120; // px
const SWIPE_VELOCITY = 0.5; // px/мс
const MAX_ROTATION = 12; // градусов
const PILL_DRAG = 24; // px: drag таблетки считается «раскрытием»

/** Значение CSS-переменной motion-токена в мс (например, '300ms' → 300) */
function tokenMs(name: string, fallback: number): number {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const value = parseFloat(raw);
  return Number.isFinite(value) ? (raw.endsWith('ms') ? value : value * 1000) : fallback;
}

function tokenEase(name: string, fallback: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}

export function initMatch(): void {
  const root = document.querySelector<HTMLElement>('[data-match]');
  if (!root || root.dataset.matchReady) return;
  root.dataset.matchReady = '';

  const frame = root.querySelector<HTMLElement>('[data-match-frame]');
  const status = root.querySelector<HTMLElement>('[data-match-status]');
  const pills = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-match-open]'));
  const closeBtn = root.querySelector<HTMLButtonElement>('[data-match-close]');
  const cards = Array.from(root.querySelectorAll<HTMLElement>('[data-match-card]'));
  const desktop = window.matchMedia(DESKTOP);

  const cardOf = (state: MatchState): HTMLElement | undefined =>
    cards.find((c) => c.dataset.matchCard === (state === 'nope' ? 'no' : 'yes'));

  const announce = (text: string): void => {
    if (status) status.textContent = text;
  };

  // ───────── Состояние mobile ─────────
  function setState(next: MatchState, focus: 'card' | 'pill' | null = null): void {
    const prev = root!.dataset.state as MatchState;
    root!.dataset.state = next;
    for (const pill of pills) {
      pill.setAttribute('aria-expanded', String(pill.dataset.matchOpen === next));
    }
    // Свернувшаяся карточка при следующем раскрытии снова нейтральна (новый экземпляр варианта в Figma)
    for (const card of cards) {
      const open = (card.dataset.matchCard === 'no' && next === 'nope') || (card.dataset.matchCard === 'yes' && next === 'like');
      if (!open) card.removeAttribute('data-flip');
    }
    if (focus === 'card') cardOf(next)?.focus({ preventScroll: true });
    if (focus === 'pill' && prev !== 'idle') {
      pills.find((p) => p.dataset.matchOpen === prev)?.focus({ preventScroll: true });
    }
  }

  for (const pill of pills) {
    const target: MatchState = pill.dataset.matchOpen === 'like' ? 'like' : 'nope';
    let startX = 0;
    let tracking = false;

    pill.addEventListener('click', (e) => {
      setState(target, e.detail === 0 ? 'card' : null); // с клавиатуры (detail 0) переводим фокус на карточку
    });
    // drag таблетки (ON_DRAG в Figma) — тоже раскрывает
    pill.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      startX = e.clientX;
      tracking = true;
    });
    pill.addEventListener('pointermove', (e) => {
      if (!tracking || Math.abs(e.clientX - startX) < PILL_DRAG) return;
      tracking = false;
      setState(target);
    });
    const stop = (): void => {
      tracking = false;
    };
    pill.addEventListener('pointerup', stop);
    pill.addEventListener('pointercancel', stop);
  }

  closeBtn?.addEventListener('click', (e) => setState('idle', e.detail === 0 ? 'pill' : null));

  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !desktop.matches && root.dataset.state !== 'idle') {
      setState('idle', 'pill');
    }
  });

  // ───────── Свайп карточек ─────────
  function frameScale(): number {
    // на desktop композиция масштабируется transform: scale(--s) — переводим экранные px в px макета
    if (!frame || !frame.offsetWidth) return 1;
    return frame.getBoundingClientRect().width / frame.offsetWidth || 1;
  }

  const isDecided = (card: HTMLElement): boolean => desktop.matches !== card.hasAttribute('data-flip');

  function describe(card: HTMLElement): string {
    if (!isDecided(card)) return 'Выбор снят';
    return card.dataset.matchCard === 'no' ? 'Выбрано: скорее нет' : 'Выбрано: скорее да';
  }

  for (const card of cards) {
    const body = card.querySelector<HTMLElement>('.match-card__body');
    if (!body) continue;

    let pointerId = -1;
    let startX = 0;
    let dx = 0;
    let lastX = 0;
    let lastT = 0;
    let velocity = 0;
    let moved = false;
    let busy = false;

    const setDrag = (x: number): void => {
      const rotation = Math.max(-MAX_ROTATION, Math.min(MAX_ROTATION, (x / SWIPE_DISTANCE) * MAX_ROTATION));
      card.style.setProperty('--dx', `${x}px`);
      card.style.setProperty('--r', `${rotation}deg`);
    };

    const clearDrag = (): void => {
      card.style.removeProperty('--dx');
      card.style.removeProperty('--r');
    };

    /** Свайп: улёт в сторону dir (−1 влево, +1 вправо) и смена состояния «решение ⇄ нейтрально» */
    function flip(dir: -1 | 1, from: number): void {
      busy = true;
      const finish = (): void => {
        if (card.hasAttribute('data-flip')) card.removeAttribute('data-flip');
        else card.setAttribute('data-flip', '');
        clearDrag();
        card.classList.remove('is-dragging', 'is-returning');
        announce(describe(card));
        busy = false;
      };

      if (prefersReducedMotion() || typeof body!.animate !== 'function') {
        finish();
        return;
      }

      const distance = 460 * dir;
      const fromRotation = Math.max(-MAX_ROTATION, Math.min(MAX_ROTATION, (from / SWIPE_DISTANCE) * MAX_ROTATION));
      card.classList.add('is-dragging'); // отключает CSS-переходы на время WAAPI
      const out = body!.animate(
        [
          { transform: `translateX(${from}px) rotate(${fromRotation}deg)`, opacity: 1 },
          { transform: `translateX(${distance}px) rotate(${dir * 18}deg)`, opacity: 0 },
        ],
        { duration: tokenMs('--dur-fast', 200) + 60, easing: tokenEase('--ease-in-out', 'ease-in-out'), fill: 'forwards' },
      );
      out.finished
        .then(() => {
          finish();
          // возвращаемся на место с новым состоянием
          const back = body!.animate(
            [
              { transform: 'scale(0.92)', opacity: 0 },
              { transform: 'none', opacity: 1 },
            ],
            { duration: tokenMs('--dur-base', 300), easing: tokenEase('--ease-out', 'ease-out') },
          );
          out.cancel();
          return back.finished;
        })
        .catch(() => {
          out.cancel();
          finish();
        });
    }

    card.addEventListener('pointerdown', (e) => {
      if (busy || pointerId !== -1) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      pointerId = e.pointerId;
      startX = lastX = e.clientX;
      lastT = e.timeStamp;
      dx = 0;
      velocity = 0;
      moved = false;
      card.classList.remove('is-returning');
      try {
        card.setPointerCapture(e.pointerId);
      } catch {
        /* pointer уже снят */
      }
    });

    card.addEventListener('pointermove', (e) => {
      if (e.pointerId !== pointerId) return;
      const scale = frameScale();
      dx = (e.clientX - startX) / scale;
      if (!moved && Math.abs(dx) < 4) return;
      if (!moved) {
        moved = true;
        card.classList.add('is-dragging');
      }
      const dt = e.timeStamp - lastT;
      if (dt > 0) {
        // экспоненциальное сглаживание скорости (px макета/мс)
        velocity = 0.6 * ((e.clientX - lastX) / scale / dt) + 0.4 * velocity;
      }
      lastX = e.clientX;
      lastT = e.timeStamp;
      setDrag(dx);
    });

    const release = (e: PointerEvent, cancelled: boolean): void => {
      if (e.pointerId !== pointerId) return;
      pointerId = -1;
      try {
        card.releasePointerCapture(e.pointerId);
      } catch {
        /* уже снят */
      }
      if (!moved) return;
      const swipe = !cancelled && (Math.abs(dx) >= SWIPE_DISTANCE || (Math.abs(velocity) > SWIPE_VELOCITY && Math.abs(dx) > 16));
      if (swipe) {
        flip(dx < 0 ? -1 : 1, dx);
      } else {
        // возврат пружиной
        card.classList.remove('is-dragging');
        if (!prefersReducedMotion()) card.classList.add('is-returning');
        clearDrag();
        const onEnd = (): void => card.classList.remove('is-returning');
        body.addEventListener('transitionend', onEnd, { once: true });
      }
    };

    card.addEventListener('pointerup', (e) => release(e, false));
    card.addEventListener('pointercancel', (e) => release(e, true));

    // drag не должен выделять текст / тянуть картинку
    card.addEventListener('dragstart', (e) => e.preventDefault());

    card.addEventListener('keydown', (e) => {
      if (busy || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
      e.preventDefault();
      flip(e.key === 'ArrowLeft' ? -1 : 1, 0);
    });
  }
}
