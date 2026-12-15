// Слайдер в модалке (UI_SPEC §3.4) и карусели карточек на страницах (§3.5).
import { prefersReducedMotion } from './motion';

const behavior = (): ScrollBehavior => (prefersReducedMotion() ? 'auto' : 'smooth');

function setDots(root: HTMLElement, index: number) {
  root.querySelectorAll<HTMLElement>('[data-dot]').forEach((d, i) => d.classList.toggle('is-active', i === index));
}

/** Слайдер в модалке: [data-gallery] > [data-gallery-viewport] > [data-gallery-track] > [data-slide] */
function initGallery(root: HTMLElement) {
  if (root.dataset.ready) return;
  root.dataset.ready = '1';
  const viewport = root.querySelector<HTMLElement>('[data-gallery-viewport]')!;
  const slides = [...root.querySelectorAll<HTMLElement>('[data-slide]')];
  const prev = root.querySelector<HTMLButtonElement>('[data-gallery-prev]');
  const next = root.querySelector<HTMLButtonElement>('[data-gallery-next]');
  const counter = root.querySelector<HTMLElement>('[data-gallery-counter]');
  let index = 0;

  const go = (i: number) => {
    index = Math.max(0, Math.min(slides.length - 1, i));
    viewport.scrollTo({ left: index * viewport.clientWidth, behavior: behavior() });
    update();
  };

  const update = () => {
    if (prev) prev.disabled = index === 0;
    if (next) next.disabled = index === slides.length - 1;
    setDots(root, index);
    if (counter) counter.textContent = `${index + 1} / ${slides.length}`;
    root.querySelectorAll<HTMLElement>('[data-caption]').forEach((c, i) => c.classList.toggle('is-active', i === index));
  };

  prev?.addEventListener('click', () => go(index - 1));
  next?.addEventListener('click', () => go(index + 1));
  viewport.addEventListener('click', () => go(index + 1 < slides.length ? index + 1 : index));
  viewport.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') go(index - 1);
    if (e.key === 'ArrowRight') go(index + 1);
  });
  // свайп / прокрутка тачпадом — синхронизируем индекс
  let t = 0;
  viewport.addEventListener('scroll', () => {
    clearTimeout(t);
    t = window.setTimeout(() => {
      const i = Math.round(viewport.scrollLeft / viewport.clientWidth);
      if (i !== index) {
        index = i;
        update();
      }
    }, 80);
  });
  // при открытии модалки — к первому слайду
  root.closest('dialog')?.addEventListener('modal:open', () => {
    viewport.scrollTo({ left: 0, behavior: 'auto' });
    index = 0;
    update();
  });
  update();
}

/**
 * Карусель карточек на странице: [data-carousel] > [data-carousel-track] (scroll-snap),
 * необязательно [data-carousel-prev], [data-carousel-next] (desktop), [data-dots] (mobile).
 * Стрелки листают на ширину видимой группы; на краях — disabled. Активная точка — по IntersectionObserver.
 */
function initCarousel(root: HTMLElement) {
  if (root.dataset.ready) return;
  root.dataset.ready = '1';
  const track = root.querySelector<HTMLElement>('[data-carousel-track]')!;
  const items = [...track.children] as HTMLElement[];
  const prev = root.querySelector<HTMLButtonElement>('[data-carousel-prev]');
  const next = root.querySelector<HTMLButtonElement>('[data-carousel-next]');

  const update = () => {
    const max = track.scrollWidth - track.clientWidth - 2;
    if (prev) prev.disabled = track.scrollLeft <= 2;
    if (next) next.disabled = track.scrollLeft >= max;
  };
  prev?.addEventListener('click', () => track.scrollBy({ left: -track.clientWidth, behavior: behavior() }));
  next?.addEventListener('click', () => track.scrollBy({ left: track.clientWidth, behavior: behavior() }));
  track.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
  update();

  if (root.querySelector('[data-dot]')) {
    // Клик по точке — к своей карточке (дубль стрелок для мыши; для клавиатуры есть стрелки)
    root.querySelectorAll<HTMLElement>('[data-dot]').forEach((dot, i) => {
      dot.addEventListener('click', () => {
        const item = items[i];
        if (item) track.scrollTo({ left: item.offsetLeft - items[0].offsetLeft, behavior: behavior() });
      });
    });
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible) setDots(root, items.indexOf(visible.target as HTMLElement));
      },
      { root: track, threshold: [0.6] },
    );
    items.forEach((it) => io.observe(it));
  }
}

export function initGalleries() {
  document.querySelectorAll<HTMLElement>('[data-gallery]').forEach(initGallery);
}

export function initCarousels() {
  document.querySelectorAll<HTMLElement>('[data-carousel]').forEach(initCarousel);
}
