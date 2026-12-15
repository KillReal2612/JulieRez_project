// Общие данные сайта: адреса страниц, меню, контакты (docs/HANDOFF.md §2, §7; UI_SPEC §1, §2, §3.7).

export const SITE_URL = 'https://julierez.ru';
export const SITE_NAME = 'Юлия Резниченко';

export const HR_INSTAGRAM_HANDLE = 'anastacia_shh';
export const HR_INSTAGRAM_URL = `https://www.instagram.com/${HR_INSTAGRAM_HANDLE}/`;

/** Все маршруты сайта (SEO_SPEC §1.2) — единый источник для ссылок */
export const ROUTES = {
  home: '/',
  services: '/services',
  approach: '/approach',
  cases: '/cases',
  keyCases: '/cases#key-cases',
  content: '/cases#content',
  b2b: '/cases/acecase-b2b',
  b2c: '/cases/acecase-b2c',
  personalBrand: '/cases/personal-brand',
  about: '/about',
  career: '/about#career',
  practice: '/approach#practice',
  visual: '/practice/visual',
  shoots: '/practice/shoots',
  reels: '/practice/reels',
  design: '/practice/design',
  posts: '/practice/design/posts',
  privacy: '/privacy',
  consent: '/privacy#consent',
  cookies: '/privacy#cookies',
  form: '#form',
} as const;

export type NavKey = 'services' | 'approach' | 'cases' | 'about';

/** Пункты шапки (desktop + mobile) */
export const NAV: { key: NavKey; label: string; href: string }[] = [
  { key: 'services', label: 'Услуги', href: ROUTES.services },
  { key: 'approach', label: 'Подход', href: ROUTES.approach },
  { key: 'cases', label: 'Кейсы', href: ROUTES.cases },
  { key: 'about', label: 'Обо мне', href: ROUTES.about },
];

/** Дропдаун «Кейсы» (UI_SPEC §3.7, 2026-12-08); divider — разделитель перед «Контент» */
export const CASES_MENU: { label: string; href: string; divider?: boolean }[] = [
  { label: 'Ключевые кейсы', href: ROUTES.keyCases },
  { label: 'AceCase B2B', href: ROUTES.b2b },
  { label: 'AceCase B2C', href: ROUTES.b2c },
  { label: 'HR эксперт — ЛБ', href: ROUTES.personalBrand },
  { label: 'Контент', href: ROUTES.content, divider: true },
];

/** Активный пункт шапки по адресу страницы (UI_SPEC §1: кейсы и практики → «Кейсы») */
export function activeNav(pathname: string): NavKey | null {
  const p = pathname.replace(/\.html$/, '').replace(/\/+$/, '') || '/';
  if (p.startsWith('/services')) return 'services';
  if (p.startsWith('/approach')) return 'approach';
  if (p.startsWith('/cases') || p.startsWith('/practice')) return 'cases';
  if (p.startsWith('/about')) return 'about';
  return null;
}

export const CONTACTS = {
  email: 'julierez12@gmail.com',
  instagram: 'https://www.instagram.com/juliarez/',
  telegram: 'https://t.me/julierez',
  vk: 'https://vk.com/julierez',
};

/** Иконки футера в порядке макета (Footer 2029:1809) */
export const SOCIALS = [
  { key: 'gmail', label: 'Написать на почту', href: `mailto:${CONTACTS.email}`, external: false },
  { key: 'instagram', label: 'Instagram*', href: CONTACTS.instagram, external: true },
  { key: 'telegram', label: 'Telegram', href: CONTACTS.telegram, external: true },
  { key: 'vk', label: 'ВКонтакте', href: CONTACTS.vk, external: true },
] as const;

export const META_FOOTNOTE =
  '*Instagram и Facebook принадлежат компании Meta Platforms Inc., деятельность которой признана экстремистской и запрещена на территории Российской Федерации.';
