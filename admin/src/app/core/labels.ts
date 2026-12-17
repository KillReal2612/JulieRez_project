import { LeadStatus } from './models';

export const STATUS_LABELS: Record<LeadStatus, string> = {
  new: 'Новая',
  in_progress: 'В работе',
  closed: 'Закрыта',
};

export const STATUSES = Object.keys(STATUS_LABELS) as LeadStatus[];

/** Подписи фильтра списка */
export const STATUS_FILTER_LABELS: Record<LeadStatus, string> = {
  new: 'Новые',
  in_progress: 'В работе',
  closed: 'Закрытые',
};

/** Форматы из site/src/components/services/Formats.astro */
export const SERVICE_LABELS: Record<string, string> = {
  consult: 'Консультация',
  audit: 'Аудит проекта',
  strategy: 'Разработка стратегии',
  support: 'Стратегия + сопровождение',
  manage: 'Управление проектом',
  single: 'Отдельная задача',
};

/** Где была кнопка — docs/ANALYTICS_MAP.md */
export const CTA_SOURCE_LABELS: Record<string, string> = {
  header: 'Шапка сайта',
  mobile_menu: 'Мобильное меню',
  formats: 'Блок «Форматы работы»',
  '404': 'Страница 404',
  inline_form: 'Форма внизу страницы',
  modal_direct: 'Форма по прямой ссылке',
};

export const FORM_TYPE_LABELS: Record<string, string> = {
  modal: 'Всплывающее окно',
  inline: 'Форма на странице',
};

/** Ссылка, по которой можно сразу написать: почта, телефон, Telegram, сайт. */
export function contactHref(contact: string): string | null {
  const c = contact.trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c)) return `mailto:${c}`;
  if (/^\+?[\d\s()-]{10,}$/.test(c)) return `tel:${c.replace(/[^\d+]/g, '')}`;
  if (/^@[A-Za-z0-9_]{4,32}$/.test(c)) return `https://t.me/${c.slice(1)}`;
  if (/^(https?:\/\/)?(t\.me|vk\.com|wa\.me|instagram\.com)\/\S+$/i.test(c)) return c.startsWith('http') ? c : `https://${c}`;
  return null;
}
