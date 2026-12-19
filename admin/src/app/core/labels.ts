import { JourneySummary, LeadStatus } from './models';

export const STATUS_LABELS: Record<LeadStatus, string> = {
  new: 'Новая',
  in_progress: 'В работе',
  closed: 'Закрыта',
};
export const STATUSES = Object.keys(STATUS_LABELS) as LeadStatus[];
/** Класс цвета статуса из макета: p0 новая, p1 в работе, p2 закрыта. */
export const statusClass = (s: string) => 'p' + Math.max(0, STATUSES.indexOf(s as LeadStatus));

/** Форматы из site/src/components/services/Formats.astro (и api/src/Admin/Labels.php) */
export const SERVICE_LABELS: Record<string, string> = {
  consult: 'Консультация',
  audit: 'Аудит проекта',
  strategy: 'Разработка стратегии',
  support: 'Стратегия + сопровождение',
  manage: 'Управление проектом',
  single: 'Отдельная задача',
};

/** Группы источника — api/src/Lead/SourceGroup.php; none — посетитель не дал согласие на аналитику. */
export const SOURCE_LABELS: Record<string, string> = {
  vk: 'ВКонтакте',
  telegram: 'Telegram',
  yandex: 'Яндекс',
  google: 'Google',
  avito: 'Авито',
  instagram: 'Instagram',
  hh: 'HeadHunter',
  dzen: 'Дзен',
  threads: 'Threads',
  job_chats: 'Чаты вакансий',
  influencer: 'Блогеры',
  referral: 'Рекомендация',
  other: 'Другое',
  direct: 'Прямой заход',
  none: 'Нет данных',
};
export const sourceLabel = (group: string | null) => SOURCE_LABELS[group ?? 'none'] ?? group ?? 'Нет данных';

export const FORM_LABELS: Record<string, string> = { modal: 'Модальная', inline: 'Встроенная', manual: 'Вручную' };
/** form_type заявки, заведённой в админке (api LeadAdminQuery::FORM_MANUAL). */
export const MANUAL = 'manual';

/** Причины удаления заявки — как api Labels::DELETE_REASONS (журнал lead_deletion). */
export const DELETE_REASONS: Record<string, string> = {
  withdrawn: 'Отзыв согласия или просьба клиента',
  expired: 'Истёк срок хранения',
  spam: 'Спам или тестовая заявка',
};
/** «Модальная форма», «Заведена вручную» — подпись под услугой. */
export function formLabel(type: string | null | undefined): string {
  if (!type) return 'Форма не указана';
  return type === MANUAL ? 'Заведена вручную' : (FORM_LABELS[type] ?? type) + ' форма';
}

/** Где была кнопка — docs/ANALYTICS_MAP.md */
export const CTA_SOURCE_LABELS: Record<string, string> = {
  header: 'Шапка сайта',
  mobile_menu: 'Мобильное меню',
  formats: 'Форматы работы',
  match: 'Мэтч',
  '404': 'Страница 404',
  inline_form: 'Форма на странице',
  modal_direct: 'Форма по прямой ссылке',
};

/** Типы работ портфолио (site/src/lib/work.ts) */
export const WORK_LABELS: Record<string, string> = {
  stories: 'Сторис',
  posts: 'Пост',
  visual: 'Визуал',
  shoots: 'Съёмка',
  carousel: 'Галерея кейса',
};

export const CHANNEL_LABELS: Record<string, string> = {
  telegram: 'Telegram', instagram: 'Instagram', vk: 'ВКонтакте', email: 'почту', tiktok: 'TikTok',
  youtube: 'YouTube', max: 'MAX', pinterest: 'Pinterest',
};

/** Страницы сайта (site/src/pages). Неизвестный путь показываем как есть. */
const PAGES: Record<string, string> = {
  '/': 'Главная',
  '/about': 'Обо мне',
  '/approach': 'Подход',
  '/services': 'Услуги',
  '/cases': 'Кейсы',
  '/cases/acecase-b2b': 'Кейс · AceCase B2B',
  '/cases/acecase-b2c': 'Кейс · AceCase B2C',
  '/cases/personal-brand': 'Кейс · HR-эксперт',
  '/practice': 'Практика',
  '/practice/design': 'Дизайн',
  '/practice/design/posts': 'Дизайн · посты',
  '/practice/reels': 'Reels',
  '/practice/shoots': 'Съёмки',
  '/practice/visual': 'Визуал',
  '/privacy': 'Политика',
  '/404': 'Страница 404',
};
export function pageLabel(path: string | null | undefined, title?: string): string {
  if (!path) return '—';
  if (PAGES[path]) return PAGES[path];
  if (path.startsWith('/practice/visual/')) return 'Визуал' + (title ? ' · ' + title : '');
  return title || path;
}

const plural = (n: number, one: string, few: string, many: string) => {
  const t = n % 100, u = n % 10;
  return t > 10 && t < 20 ? many : u === 1 ? one : u >= 2 && u <= 4 ? few : many;
};
export const cases = (n: number) => `${n} ${plural(n, 'кейс', 'кейса', 'кейсов')}`;
export const works = (n: number) => `${n} ${plural(n, 'работа', 'работы', 'работ')}`;
export const slidesOf = (seen: number, total: number) => `${seen} из ${total} ${total === 1 ? 'слайда' : 'слайдов'}`;

export function duration(seconds: number): string {
  if (seconds < 60) return `${seconds} с`;
  const h = Math.floor(seconds / 3600), m = Math.floor((seconds % 3600) / 60), s = seconds % 60;
  if (h) return `${h} ч ${m} мин`;
  return `${m} мин ${String(s).padStart(2, '0')} с`;
}

/** «2 кейса · 4 работы» — подпись под длительностью в списке. */
export function summaryLine(s: JourneySummary): string {
  const parts = [s.cases ? cases(s.cases) : '', s.works ? works(s.works) : ''].filter(Boolean);
  return parts.join(' · ') || 'Без просмотра работ';
}

/** Ссылка, по которой можно сразу написать: почта, телефон, Telegram, сайт. */
export function contactHref(contact: string): string | null {
  const c = contact.trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c)) return `mailto:${c}`;
  if (/^\+?[\d\s()-]{10,}$/.test(c)) return `tel:${c.replace(/[^\d+]/g, '')}`;
  if (/^@[A-Za-z0-9_]{4,32}$/.test(c)) return `https://t.me/${c.slice(1)}`;
  if (/^(https?:\/\/)?(t\.me|vk\.com|wa\.me|instagram\.com)\/\S+$/i.test(c)) return c.startsWith('http') ? c : `https://${c}`;
  return null;
}

export const initials = (name: string) =>
  name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('') || '?';
