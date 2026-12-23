export type LeadStatus = 'new' | 'in_progress' | 'closed';

export interface JourneySummary {
  duration: number;
  cases: number;
  works: number;
  slides_seen: number;
  slides_total: number;
  videos: number;
  videos_full: number;
}

export interface LeadListItem {
  id: number;
  created_at: string;
  status: LeadStatus;
  name: string;
  contact: string;
  service_id: string | null;
  /** Что за задача у «Отдельной задачи» — вписано в админке. */
  service_note: string | null;
  form_type: string | null;
  source_group: string | null;
  /** Посетитель разрешил аналитику (сайт прислал источник визита). */
  analytics: boolean;
  journey_summary: JourneySummary | null;
}

export interface LeadList {
  items: LeadListItem[];
  total: number;
  page: number;
  per_page: number;
  counts: Record<LeadStatus, number>;
  /** Источник (группа или «группа:метка») → число заявок; `none` — без аналитики. */
  sources: Record<string, number>;
}

/** Шаг пути до заявки (site/src/scripts/analytics/journey.ts → api JourneyParser). */
export interface JourneyStep {
  at: string;
  type: 'page' | 'work' | 'video' | 'cta' | 'service' | 'contact';
  path: string;
  title?: string;
  id?: string;
  kind?: string;
  slides?: string;
  percent?: number;
}

export interface LeadNote {
  id: number;
  created_at: string;
  body: string;
}

export interface Lead {
  id: number;
  created_at: string;
  updated_at: string | null;
  status: LeadStatus;
  name: string;
  contact: string;
  message: string | null;
  /** Ответ на необязательный вопрос формы «Откуда вы обо мне узнали?», свободный текст. */
  heard_from: string | null;
  page: string;
  source_group: string | null;
  form: Record<string, string | number | null>;
  attribution: Record<string, string | null>;
  journey: JourneyStep[] | null;
  journey_summary: JourneySummary | null;
  notes: LeadNote[];
  consent: {
    created_at: string;
    ip: string | null;
    user_agent: string | null;
    page_url: string;
    version: string;
  } | null;
}

/** Поля, которые админка заводит и правит (api LeadInput). created_at — московское «2026-12-18T14:05». */
export interface LeadFields {
  name?: string;
  contact?: string;
  message?: string | null;
  heard_from?: string | null;
  service_id?: string | null;
  service_note?: string | null;
  source_group?: string | null;
  status?: LeadStatus;
  created_at?: string;
}

/** Тело ошибки API: {"success": false, "error": "…"} */
export interface ApiError {
  success: false;
  error: string;
  fields?: Record<string, string>;
  retry_after_minutes?: number;
}

/** Короткая ссылка julierez.ru/{slug} — раздел «UTM и ссылки» (api AdminLinkController). */
export interface ShortLink {
  id: number;
  slug: string;
  name: string;
  /** Путь на сайте без меток: /services?x=1#faq */
  target: string;
  utm_source: string;
  utm_medium: string;
  utm_campaign: string;
  utm_content: string | null;
  utm_term: string | null;
  active: boolean;
  /** Переходы по короткой ссылке — не визиты Метрики. */
  clicks: number;
  last_click_at: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
  full_url: string;
  short_url: string;
}

export interface ShortLinkList {
  items: ShortLink[];
  total: number;
  /** utm_source (строчными) → число ссылок */
  sources: Record<string, number>;
}

/** Шаг графика: столбик — час, день (московский) или неделя с понедельника. */
export type ClickStep = 'hour' | 'day' | 'week';

export interface ClickCount {
  /** device: mobile | tablet | desktop; os: ios | android | windows | macos | linux; sources: приложение или домен. null — не определили. */
  key: string | null;
  clicks: number;
}

/** Один клик: at — ISO с московским смещением; source — приложение или домен, null — не определили. */
export interface RecentClick {
  id: number;
  at: string;
  device: string;
  os: string | null;
  source: string | null;
  link: { id: number; name: string; slug: string };
}

/** GET /api/admin/links/clicks — графики кликов по одной ссылке или по всем. */
export interface ClickStats {
  from: string;
  to: string;
  step: ClickStep;
  total: number;
  /** at: «2026-12-20» или «2026-12-20T14:00» (час), московское время; пустые столбики тоже есть. */
  series: { at: string; clicks: number }[];
  devices: ClickCount[];
  os: ClickCount[];
  sources: ClickCount[];
  /** Время суток: 24 числа — клики в 0:00–0:59 … 23:00–23:59 по Москве за период. */
  hours: number[];
  /** Последние клики периода, от новых (первые 20; дальше — clicks/recent). */
  recent: RecentClick[];
  /** Первый день с записанными кликами; раньше 20.12.2026 даты не сохранялись. */
  tracked_since: string | null;
  /** Клики без даты — засчитаны до 20.12.2026 и на график не попадают. */
  untracked: number;
  /** Только для всех ссылок: самые кликабельные за период. */
  links?: { id: number; name: string; slug: string; clicks: number }[];
}

export type ShortLinkFields = Partial<Pick<ShortLink,
  'name' | 'target' | 'slug' | 'active' | 'utm_source' | 'utm_medium' | 'utm_campaign' | 'utm_content' | 'utm_term'>>;
