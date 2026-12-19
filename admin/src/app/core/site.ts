import { computed, signal } from '@angular/core';

/** Адрес сайта: из него и пути собираются полные ссылки (api SITE_ORIGIN). */
export const SITE_ORIGIN = 'https://julierez.ru';

/** Страницы сайта для генератора ссылок — по sitemap.xml (2026-12-18). Другие адреса — «Свой адрес». */
export const SITE_PAGES: { path: string; label: string }[] = [
  { path: '/', label: 'Главная' },
  { path: '/services', label: 'Услуги' },
  { path: '/cases', label: 'Кейсы' },
  { path: '/cases/acecase-b2b', label: 'Кейс AceCase B2B' },
  { path: '/cases/acecase-b2c', label: 'Кейс AceCase B2C' },
  { path: '/cases/personal-brand', label: 'Кейс «Личный бренд»' },
  { path: '/approach', label: 'Как я работаю' },
  { path: '/about', label: 'Обо мне' },
  { path: '/practice/visual', label: 'Визуал' },
  { path: '/practice/shoots', label: 'Съёмки' },
  { path: '/practice/reels', label: 'Reels' },
  { path: '/practice/design', label: 'Дизайн Stories' },
  { path: '/practice/design/posts', label: 'Дизайн постов' },
  { path: '/practice/visual/le-mondo-delif', label: 'Визуал · Le mondo d’Elif' },
  { path: '/practice/visual/web-designer', label: 'Визуал · Веб-дизайнер' },
  { path: '/practice/visual/seller-wb', label: 'Визуал · Личный бренд предпринимателя' },
  { path: '/practice/visual/digital-agency', label: 'Визуал · Digital-агентство' },
  { path: '/practice/visual/sneakers', label: 'Визуал · MCROSS' },
  { path: '/practice/visual/glinka', label: 'Визуал · Глин’Ка' },
];

// ── Схема UTM-меток (согласована с Юлей 2026-12-19; Google-таблица «UTM-метки [julierez]», лист «Схема julierez») ──
// Источник — где именно (площадка, чат, блогер); канал — как (тип размещения, платно или нет);
// кампания — зачем; контент — что именно (формат + дата ГГ_ММ_ДД); ключевое слово — для кого (необязательно).

/** formats — ключ FORMATS_BY: какие форматы контента предлагать для этого источника; id — своя кнопка Юли. */
export interface SourcePreset { label: string; source: string; medium: string; slug: string; formats?: string; id?: number }
/** Кнопка канала, кампании или ключевого слова; id — своя кнопка Юли. */
export interface TagPreset { label: string; value: string; id?: number }

/** Группы источников — ключ хранится у своих кнопок (api UtmPresetQuery::GROUPS). */
export type SourceGroupKey = 'social' | 'work' | 'job_chats' | 'influencer' | 'other';

/** Источники по группам: кнопка ставит источник, обычный для него канал и основу короткого идентификатора. */
export const SOURCE_GROUPS: { key: SourceGroupKey; title: string; items: SourcePreset[] }[] = [
  {
    key: 'social',
    title: 'Мои соцсети',
    items: [
      { label: 'Telegram', source: 'telegram', medium: 'social', slug: 'tg', formats: 'tg' },
      { label: 'Threads', source: 'threads', medium: 'social', slug: 'threads', formats: 'threads' },
      { label: 'Instagram', source: 'instagram', medium: 'social', slug: 'inst', formats: 'inst' },
      { label: 'VK', source: 'vk', medium: 'social', slug: 'vk', formats: 'vk' },
      { label: 'Дзен', source: 'dzen', medium: 'social', slug: 'dzen', formats: 'dzen' },
      { label: 'TikTok', source: 'tiktok', medium: 'social', slug: 'tiktok', formats: 'tiktok' },
      { label: 'YouTube', source: 'youtube', medium: 'social', slug: 'youtube', formats: 'yt' },
      { label: 'Max', source: 'max', medium: 'social', slug: 'max', formats: 'max' },
      { label: 'Pinterest', source: 'pinterest', medium: 'social', slug: 'pinterest', formats: 'pinterest' },
    ],
  },
  {
    key: 'work',
    title: 'Работа и объявления',
    items: [
      { label: 'HH', source: 'hh', medium: 'jobs', slug: 'hh', formats: 'hh' },
      { label: 'Авито', source: 'avito', medium: 'classifieds', slug: 'avito', formats: 'avito' },
    ],
  },
  {
    key: 'job_chats',
    title: 'Чаты вакансий',
    items: [
      { label: 'Вакансии Инфобизнес', source: 'vacancies_infobiz', medium: 'job_chat', slug: 'infobiz', formats: 'chat' },
      { label: 'Мари про вакансии', source: 'mari_vacancies', medium: 'job_chat', slug: 'mari', formats: 'chat' },
      { label: 'Мир креаторов', source: 'creators_world', medium: 'job_chat', slug: 'creators-world', formats: 'chat' },
      { label: 'Креаторы', source: 'creators', medium: 'job_chat', slug: 'creators', formats: 'chat' },
    ],
  },
  {
    key: 'influencer',
    title: 'Блогеры',
    items: [{ label: 'Даня Волк', source: 'danya_volk', medium: 'influencer_paid', slug: 'volk' }],
  },
  {
    key: 'other',
    title: 'Другое',
    items: [
      { label: 'Email', source: 'email', medium: 'email', slug: 'email', formats: 'email' },
      { label: 'Офлайн', source: 'offline', medium: 'offline', slug: 'offline', formats: 'offline' },
    ],
  },
];
export const LINK_PRESETS: SourcePreset[] = SOURCE_GROUPS.flatMap((g) => g.items);

/** Каналы (utm_medium). */
export const MEDIUM_PRESETS: TagPreset[] = [
  { label: 'Соцсети', value: 'social' },
  { label: 'Соцсети, платно', value: 'paid_social' },
  { label: 'Чат вакансий', value: 'job_chat' },
  { label: 'Блогер, платно', value: 'influencer_paid' },
  { label: 'Блогер, бартер', value: 'influencer_free' },
  { label: 'Сайт вакансий', value: 'jobs' },
  { label: 'Объявление', value: 'classifieds' },
  { label: 'Письмо', value: 'email' },
  { label: 'Офлайн', value: 'offline' },
  { label: 'Рекомендация', value: 'referral' },
];

/** Размещение у блогера: в источнике имя, поэтому площадка уходит приставкой в контент (tg_post_26_12_19). */
export const isInfluencer = (medium: string) => medium.trim().toLowerCase().startsWith('influencer');

/** Формат контента: код в метке, подпись кнопки; dated — с датой публикации (post_26_12_19), иначе постоянное место (bio). */
export interface ContentFormat { label: string; prefix: string; dated: boolean; id?: number }
const f = (prefix: string, label: string, dated = true): ContentFormat => ({ prefix, label, dated });
const BIO = f('bio', 'Шапка профиля', false);
const CHANNEL_BIO = f('bio', 'Описание канала', false);

/**
 * Форматы по площадкам — только то, что на площадке есть (сверено 2026-12-19).
 * Один и тот же код везде значит одно и то же: post, story, video, live, comment, direct, bio.
 */
export const FORMATS_BY: Record<string, ContentFormat[]> = {
  tg: [f('post', 'Пост'), f('story', 'Сторис'), f('pinned', 'Закреп'), f('live', 'Эфир'), f('comment', 'Комментарий'), f('direct', 'Личка'), CHANNEL_BIO],
  threads: [f('post', 'Пост'), f('ghost', 'Исчезающий пост'), f('comment', 'Ответ'), f('direct', 'Личка'), BIO],
  inst: [f('post', 'Пост'), f('reels', 'Reels'), f('story', 'Сторис'), f('live', 'Эфир'), f('direct', 'Директ'), f('comment', 'Комментарий'), f('highlights', 'Актуальное', false), BIO],
  vk: [f('post', 'Пост'), f('clip', 'Клип'), f('story', 'История'), f('video', 'Видео'), f('article', 'Статья'), f('live', 'Трансляция'), f('pinned', 'Закреп'), f('comment', 'Комментарий'), f('direct', 'Сообщения'), BIO],
  dzen: [f('article', 'Статья'), f('post', 'Пост'), f('video', 'Видео'), f('short', 'Ролик'), f('comment', 'Комментарий'), CHANNEL_BIO],
  tiktok: [f('video', 'Видео'), f('carousel', 'Фото-карусель'), f('story', 'Сторис'), f('live', 'LIVE'), f('comment', 'Комментарий'), BIO],
  yt: [f('video', 'Видео'), f('shorts', 'Shorts'), f('live', 'Трансляция'), f('post', 'Пост'), f('comment', 'Комментарий'), f('bio', 'О канале', false)],
  max: [f('post', 'Пост'), f('live', 'Трансляция'), f('comment', 'Комментарий'), f('direct', 'Личка'), CHANNEL_BIO],
  pinterest: [f('pin', 'Пин'), BIO],
  hh: [f('resume', 'Резюме', false), f('letter', 'Сопроводительное письмо'), f('direct', 'Сообщение')],
  avito: [f('ad', 'Объявление'), f('resume', 'Резюме', false), f('direct', 'Сообщение')],
  chat: [f('post', 'Пост в чате'), f('comment', 'Ответ на вакансию'), f('direct', 'Личка')],
  email: [f('letter', 'Письмо'), f('signature', 'Подпись', false)],
  offline: [f('card', 'Визитка', false), f('flyer', 'Листовка'), f('event', 'Мероприятие')],
  /** Источник не из списка. */
  other: [f('post', 'Пост'), f('story', 'Сторис'), f('video', 'Видео'), f('live', 'Эфир'), f('comment', 'Комментарий'), f('direct', 'Личка'), BIO],
};

/** Площадки у блогера: код — и приставка в контенте, и ключ FORMATS_BY. */
export const PLATFORMS: { label: string; prefix: string }[] = [
  { label: 'Telegram', prefix: 'tg' },
  { label: 'Instagram', prefix: 'inst' },
  { label: 'VK', prefix: 'vk' },
  { label: 'YouTube', prefix: 'yt' },
  { label: 'Threads', prefix: 'threads' },
  { label: 'Дзен', prefix: 'dzen' },
  { label: 'TikTok', prefix: 'tiktok' },
  { label: 'Max', prefix: 'max' },
];

/** Все коды форматов (для разбора метки) с подписью из первой площадки, где формат встречается. */
export const CONTENT_FORMATS: ContentFormat[] = [...new Map(Object.values(FORMATS_BY).flat().reverse().map((x) => [x.prefix, x])).values()];

// ── Свои кнопки Юли (api /api/admin/link-presets, таблица utm_preset) — дополняют встроенные выше ──

export type PresetKind = 'source' | 'medium' | 'campaign' | 'content' | 'term';
export interface UtmPreset {
  id: number;
  kind: PresetKind;
  label: string;
  value: string;
  medium: string | null;
  source_group: SourceGroupKey | null;
  slug: string | null;
  /** Формат контента: ключ FORMATS_BY, null — у всех площадок. */
  scope: string | null;
  dated: boolean;
}
/** Загружает и меняет UtmPresetsService; всё ниже пересчитывается само. */
export const customPresets = signal<UtmPreset[]>([]);
const custom = (kind: PresetKind) => customPresets().filter((p) => p.kind === kind);

/** Источники группами — встроенные и свои. */
export const sourceGroups = computed(() => SOURCE_GROUPS.map((g) => ({
  ...g,
  items: [
    ...g.items,
    ...custom('source').filter((p) => p.source_group === g.key && !g.items.some((b) => b.source === p.value)).map((p): SourcePreset => ({
      id: p.id, label: p.label, source: p.value, medium: p.medium ?? '', slug: p.slug ?? p.value.replace(/[_.]/g, '-'),
      formats: p.medium === 'job_chat' ? 'chat' : undefined,
    })),
  ],
})));
export const linkPresets = computed(() => sourceGroups().flatMap((g) => g.items));
const tags = (base: TagPreset[], kind: PresetKind): TagPreset[] =>
  [...base, ...custom(kind).filter((p) => !base.some((b) => b.value === p.value)).map((p) => ({ id: p.id, label: p.label, value: p.value }))];
export const mediumPresets = computed(() => tags(MEDIUM_PRESETS, 'medium'));
export const termPresets = computed(() => tags(TERM_PRESETS, 'term'));
const ownCampaigns = computed(() => custom('campaign').map((p): TagPreset => ({ id: p.id, label: p.label, value: p.value })));

const ownFormat = (p: UtmPreset): ContentFormat => ({ id: p.id, label: p.label, prefix: p.value, dated: p.dated });
/** Форматы площадки: встроенные и свои (для неё или для всех площадок). */
export function formatsFor(key: string): ContentFormat[] {
  const base = FORMATS_BY[key] ?? FORMATS_BY['other'];
  const own = custom('content').filter((p) => (p.scope === null || p.scope === key) && !base.some((b) => b.prefix === p.value));
  return [...base, ...own.map(ownFormat)];
}
/** Все коды форматов, включая свои: для разбора метки и подписи. */
export const contentFormats = computed(() => [
  ...CONTENT_FORMATS,
  ...custom('content').filter((p) => !CONTENT_FORMATS.some((b) => b.prefix === p.value)).map(ownFormat),
]);

/** Метка контента: [площадка_]формат[_qr][_ГГ_ММ_ДД]; свои форматы тоже. */
const contentRe = computed(() => new RegExp(
  `^(?:(${PLATFORMS.map((p) => p.prefix).join('|')})_)?(${[...new Set(contentFormats().map((x) => x.prefix))].join('|')})(_qr)?(?:_(\\d{2})_(\\d{2})_(\\d{2}))?$`,
));

/** Разобранная метка контента; qr — ссылка для QR-кода (сканы считаются отдельно от кликов). */
export interface ContentParts {
  platform: string | null;
  format: string;
  qr: boolean;
  date: { yy: string; mm: string; dd: string } | null;
}

/** null — метка не по схеме (вписана руками). */
export function parseContent(content: string): ContentParts | null {
  const m = contentRe().exec(content.trim().toLowerCase());
  if (!m) return null;
  return { platform: m[1] ?? null, format: m[2], qr: !!m[3], date: m[4] ? { yy: m[4], mm: m[5], dd: m[6] } : null };
}

export function buildContent(p: ContentParts): string {
  return [p.platform, p.format, p.qr ? 'qr' : null, ...(p.date ? [p.date.yy, p.date.mm, p.date.dd] : [])].filter(Boolean).join('_');
}

/** Ключевое слово (необязательно): роль в вакансии, ниша. */
export const TERM_PRESETS: TagPreset[] = [
  { label: 'SMM-менеджер', value: 'smm_manager' },
  { label: 'Контент-маркетолог', value: 'content_marketer' },
  { label: 'Инфобизнес', value: 'infobiz' },
  { label: 'B2B', value: 'b2b' },
];

/** Сегодня по Москве: { yy, mm, dd } — для дат в метках (ГГ_ММ_ДД). */
export function mskDate(date = new Date()): { yy: string; mm: string; dd: string } {
  const [yy, mm, dd] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Moscow', year: '2-digit', month: '2-digit', day: '2-digit' })
    .format(date)
    .split('-');
  return { yy, mm, dd };
}

/** Кампании: портфолио и поиск работы за текущий месяц (job_search_26_12). */
export function campaignPresets(date = new Date()): TagPreset[] {
  const { yy, mm } = mskDate(date);
  const base: TagPreset[] = [
    { label: 'Портфолио', value: 'portfolio' },
    { label: `Поиск работы · ${mm}.${yy}`, value: `job_search_${yy}_${mm}` },
  ];
  return [...base, ...ownCampaigns().filter((c) => !base.some((b) => b.value === c.value))];
}

/** utm_content по формату: post_26_12_19, у блогера — tg_post_26_12_19, для QR — reels_qr_26_12_19; постоянное место — без даты (bio). */
export function contentValue(format: ContentFormat, platform: string | null, qr = false, date = new Date()): string {
  return buildContent({ platform, format: format.prefix, qr, date: format.dated ? mskDate(date) : null });
}

/** Подсказки ⓘ у полей UTM: что это и примеры — по схеме. */
export const UTM_HINTS: Record<string, { title: string; text: string; examples: string }> = {
  utm_source: {
    title: 'Источник — где именно?',
    text: 'Конкретная площадка, чат или блогер. «Соцсети» и «органику» сюда не пишем — это тип размещения, он идёт в канал.',
    examples: 'telegram, threads, instagram, hh; чат — mari_vacancies; блогер — danya_volk',
  },
  utm_medium: {
    title: 'Канал — как?',
    text: 'Тип размещения. Здесь же разница «платно / бесплатно».',
    examples: 'social — свои соцсети, paid_social — продвижение, job_chat — чат вакансий, influencer_paid / influencer_free — блогер, jobs, classifieds, email, offline, referral',
  },
  utm_campaign: {
    title: 'Кампания — зачем?',
    text: 'Цель или повод. Одна кампания может идти через разные источники — пишите одинаково.',
    examples: 'portfolio, job_search_26_12 — поиск работы за декабрь 2026, case_acecase, new_year',
  },
  utm_content: {
    title: 'Контент — что именно?',
    text: 'Формат и дата ГГ_ММ_ДД; кнопки — форматы выбранной площадки. Постоянное место (шапка, резюме, визитка) — без даты. Если в источнике имя блогера, площадку добавляем приставкой: tg_, inst_, vk_, yt_, threads_, dzen_, tiktok_, max_.',
    examples: 'post_26_12_19, reels_26_12_19, article_26_12_19, pinned_26_12_19, bio; у блогера — tg_post_26_12_19',
  },
  utm_term: {
    title: 'Ключевое слово — для кого?',
    text: 'Необязательно: роль в вакансии, ниша или тема. Дату сюда не пишем.',
    examples: 'smm_manager, content_marketer, infobiz, b2b',
  },
};
