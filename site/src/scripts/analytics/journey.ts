// Путь до заявки: что человек открыл и посмотрел за текущий визит перед отправкой формы.
// Только при согласии на аналитику (политика, п. 2.3 и 7.3). Хранится в sessionStorage вкладки
// вместе с контекстом визита, сбрасывается с ним и при отказе от cookies, уходит в API с заявкой.
// В Метрику путь не передаётся.
const key = 'jr.journey.v1';
const LIMIT = 100;

type StepType = 'page' | 'work' | 'video' | 'cta' | 'service' | 'contact';
type Step = {
  at: number;
  type: StepType;
  path: string;
  title?: string;
  id?: string;
  kind?: string;
  /** Кадры работы: 1 — просмотрен, 0 — нет. */
  slides?: string;
  percent?: number;
};

let steps: Step[] = [];
let on = false;

function save() {
  try { sessionStorage.setItem(key, JSON.stringify(steps)); } catch { /* путь остаётся в памяти вкладки */ }
}
const clip = (value: string | undefined, max: number) => value?.replace(/\s+/g, ' ').trim().slice(0, max) || undefined;
const here = () => location.pathname.replace(/\.html$/, '').replace(/\/index$/, '/').replace(/\/+$/, '') || '/';

/** fresh — новый визит (другой источник или 30 минут без действий): прошлый путь не продолжаем. */
export function startJourney(fresh: boolean) {
  on = true;
  steps = [];
  if (!fresh) {
    try {
      const saved = JSON.parse(sessionStorage.getItem(key) || '[]');
      if (Array.isArray(saved)) steps = saved.slice(-LIMIT);
    } catch { /* начнём заново */ }
  }
  save();
}

export function stopJourney() {
  on = false;
  steps = [];
  try { sessionStorage.removeItem(key); } catch { /* storage отключён */ }
}

function push(step: Omit<Step, 'at'>) {
  if (!on) return;
  steps.push({ at: Date.now(), ...step });
  // Первый шаг (вход на сайт) сохраняем, вытесняем самые ранние после него.
  if (steps.length > LIMIT) steps.splice(1, steps.length - LIMIT);
  save();
}

function last(type: StepType, id: string) {
  for (let i = steps.length - 1; i >= 0; i--) {
    if (steps[i].type === type && steps[i].id === id) return steps[i];
    if (steps[i].type === 'page') break;
  }
  return undefined;
}

export const journey = {
  page(path: string, title: string | undefined, kind: string) {
    const prev = steps.at(-1);
    if (prev?.type === 'page' && prev.path === path) return;
    push({ type: 'page', path, title: clip(title, 120), kind });
  },
  /** Открыта работа портфолио (диалог или галерея на странице). */
  work(id: string, title: string | undefined, kind: string, total: number) {
    if (last('work', id)) return;
    push({ type: 'work', path: here(), id, title: clip(title, 120), kind, ...(total > 1 ? { slides: '0'.repeat(Math.min(total, 200)) } : {}) });
  },
  slide(id: string, index: number) {
    const step = last('work', id);
    if (!on || !step?.slides || index >= step.slides.length || step.slides[index] === '1') return;
    step.slides = step.slides.slice(0, index) + '1' + step.slides.slice(index + 1);
    save();
  },
  video(id: string, title: string | undefined, percent: number) {
    if (!on) return;
    const step = last('video', id);
    if (!step) return push({ type: 'video', path: here(), id, title: clip(title, 120), percent });
    if (percent > (step.percent ?? 0)) {
      step.percent = percent;
      save();
    }
  },
  action(type: 'cta' | 'service' | 'contact', title: string | undefined, kind?: string, id?: string) {
    push({ type, path: here(), title: clip(title, 120), ...(kind ? { kind } : {}), ...(id ? { id } : {}) });
  },
};

/**
 * Сервер не принимает тело заявки больше 64 КБ (api LeadRequestParser::MAX_BODY_BYTES) и отклонил бы заявку целиком.
 * Пути — не больше 40 КБ: остальное — поля формы (сообщение до 3000 символов ≈ 6 КБ) и атрибуция.
 */
const JOURNEY_MAX_BYTES = 40_000;
const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length;

/** Для тела заявки: время шага — секунды до отправки, чтобы не зависеть от часов браузера. */
export function journeySteps() {
  if (!on) return undefined;
  const now = Date.now();
  const out = steps.map(({ at, ...step }) => ({ ago: Math.max(0, Math.round((now - at) / 1000)), ...step }));
  // Слишком длинный путь — убираем самые ранние шаги после первого: вход на сайт и шаги перед заявкой важнее середины.
  while (out.length > 2 && bytes(out) > JOURNEY_MAX_BYTES) out.splice(1, 1);
  return out;
}
