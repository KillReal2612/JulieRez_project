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

/** Быстрые пресеты источника: метки и короткий идентификатор по умолчанию. */
export const LINK_PRESETS: { label: string; source: string; medium: string; slug: string }[] = [
  { label: 'Telegram', source: 'telegram', medium: 'social', slug: 'tg' },
  { label: 'VK', source: 'vk', medium: 'social', slug: 'vk' },
  { label: 'Instagram', source: 'instagram', medium: 'social', slug: 'inst' },
  { label: 'Авито', source: 'avito', medium: 'classifieds', slug: 'avito' },
  { label: 'HH', source: 'hh', medium: 'jobs', slug: 'hh' },
  { label: 'Дзен', source: 'dzen', medium: 'blog', slug: 'dzen' },
];

/** Подсказки ⓘ у полей UTM: что это и примеры. */
export const UTM_HINTS: Record<string, { title: string; text: string; examples: string }> = {
  utm_source: {
    title: 'Источник',
    text: 'Площадка, откуда придёт человек. По этой метке Метрика и заявки показывают источник.',
    examples: 'telegram, vk, instagram, avito, hh, dzen',
  },
  utm_medium: {
    title: 'Канал',
    text: 'Тип размещения: соцсеть, объявление, рассылка, реклама. Помогает сравнивать каналы между собой.',
    examples: 'social — пост или профиль, classifieds — объявление, email — письмо, cpc — платная реклама',
  },
  utm_campaign: {
    title: 'Кампания',
    text: 'Повод или задача, ради которой ссылка размещена. Одна кампания может идти через разные источники.',
    examples: 'portfolio, resume, winter_audit, case_acecase',
  },
  utm_content: {
    title: 'Контент',
    text: 'Отличает ссылки внутри одной кампании: место в профиле, конкретный пост, вариант объявления.',
    examples: 'bio, post_2026_12_18, stories, button_contacts',
  },
  utm_term: {
    title: 'Ключевое слово',
    text: 'Фраза или аудитория, обычно для платной рекламы. В соцсетях и объявлениях чаще оставляют пустым.',
    examples: 'smm_specialist, audit_instagram, b2b',
  },
};
