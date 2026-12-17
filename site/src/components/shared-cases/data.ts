// Данные блоков «Ключевые кейсы» и бенто-сетки практик. Тексты — 1 в 1 из Figma (Card / Key Case 2263:9129, Bento / Контент 2273:16176).
import { ROUTES } from '@/data/site';

export type KeyCaseVariant = 'home' | 'approach' | 'cases';
export type PracticeKey = 'visual' | 'shoots' | 'reels' | 'design';

/** Кадрирование фото из Figma (imageTransform CROP): [доля ширины, доля высоты, смещение x, смещение y] */
export type Crop = [a: number, d: number, tx: number, ty: number];

export interface KeyCase {
  key: string;
  caseId: string;
  projectId: string;
  href: string;
  /** Стеклянный тег поверх фото */
  tag: string;
  title: string;
  /** Абзацы описания: в Figma один текстовый слой с переносом строки */
  text: string[];
  /**
   * Показатели (Figma «Я люблю пруфы» вариант E, 2388:5703): каждый элемент — абзац, между абзацами пустая строка;
   * `\n` — перенос строки внутри абзаца, **жирным** — ключевая цифра.
   */
  metrics: string[];
  image: string;
  alt: string;
  /** Кадрирование desktop/tablet по вариантам секции (у «Главной», «Как я работаю», «Кейсов» оно слегка различается) */
  crop: Record<KeyCaseVariant, Crop>;
  /** Кадрирование mobile (одинаково во всех трёх экранах) */
  cropMobile: Crop;
}

export const KEY_CASES: KeyCase[] = [
  {
    key: 'b2b', caseId: 'acecase-b2b', projectId: 'acecase',
    href: ROUTES.b2b,
    tag: 'AceCase B2B',
    title: 'Построение B2B-бренда с нуля',
    text: [
      'Создала не просто канал для партнёров, а полноценную B2B-систему: коммуникацию, обучение, упаковку бренда и процессы контент-отдела.',
      'Из рандомных задач в понятный бренд, с которым удобно работать и который хочется продавать.',
    ],
    metrics: ['**18 квал**-лидов в\u00a0месяц\nLTV клиента — **1\u00a0172\u00a0000\u00a0₽** за\u00a0год'],
    image: 'figma/image-9d549fdd0d17.jpg',
    alt: 'Кадр из контента AceCase B2B: две девушки держат смартфоны в ярких чехлах',
    crop: {
      home: [0.848, 0.362, 0.106, 0.368],
      approach: [0.739, 0.315, 0.129, 0.411],
      cases: [0.848, 0.362, 0.076, 0.367],
    },
    cropMobile: [0.739, 0.326, 0.129, 0.477],
  },
  {
    key: 'b2c', caseId: 'acecase-b2c', projectId: 'acecase',
    href: ROUTES.b2c,
    tag: 'AceCase B2C',
    title: 'Построение розничного бренда с нуля',
    text: [
      'Запустила B2C-направление с чистого листа и превратила его в масштабную систему продвижения: соцсети, контент, видеопродакшен, интернет-магазин, аналитику и гипотезы роста.',
    ],
    metrics: [
      '**119+ млн**\nпросмотров коротких видео за\u00a07\u00a0месяцев',
      '**×200+**\nрост брендовых запросов за\u00a0период работы',
      '**98,4\u00a0тыс.+**\nсуммарная аудитория соцсетей бренда',
      '**+30,4%**\nрост среднего чека',
    ],
    image: 'figma/image-5fdc53f92119.jpg',
    alt: 'Съёмка видео для AceCase B2C: смартфон на штативе в интерьере',
    crop: {
      home: [1.001, 0.426, -0.001, 0.329],
      approach: [1.001, 0.426, -0.001, 0.323],
      cases: [0.966, 0.412, 0.033, 0.312],
    },
    cropMobile: [0.809, 0.357, 0.191, 0.416],
  },
  {
    key: 'personal-brand', caseId: 'personal-brand', projectId: 'hr-expert',
    href: ROUTES.personalBrand,
    tag: 'HR-эксперт – ЛБ',
    title: 'Построение личного бренда с нуля',
    text: [
      'Упаковала экспертность в понятное позиционирование и контент-систему: от сценариев и прогревов до регулярного анализа и развития форматов.',
    ],
    metrics: [
      '**10,7+ млн**\nпросмотров за\u00a0198\u00a0Reels\nТоповые ролики — **≈3,4\u00a0млн** и\u00a0**≈1,9\u00a0млн**',
      '**344 → ≈1\u00a0600**\nподписчиков целевой аудитории',
      '**100+ заявок**\nна\u00a0консультации и\u00a0сопровождения, закрытые вакансии в\u00a0компании',
      '**Бренды и\u00a0медиарекламные интеграции,**\nприглашения на\u00a0мероприятия и\u00a0ТВ',
    ],
    image: 'figma/image-46ca42053dee.png',
    alt: 'Лента Instagram* HR-эксперта: сетка публикаций личного бренда',
    crop: {
      home: [1, 0.35, 0, 0.325],
      approach: [1, 0.35, 0, 0.325],
      cases: [1, 0.35, 0, 0.325],
    },
    cropMobile: [1, 0.362, 0, 0.319],
  },
];

export const KEY_CASES_LABEL: Record<KeyCaseVariant, string> = {
  home: 'КЛЮЧЕВЫЕ КЕЙСЫ',
  approach: 'КЛЮЧЕВЫЕ КЕЙСЫ',
  cases: '01 / КЛЮЧЕВЫЕ КЕЙСЫ',
};

export interface Practice {
  key: PracticeKey;
  label: string;
  href: string;
  /** Обложка на desktop (≥ 1024) и на mobile/tablet — в макете у «Съёмок» они разные */
  imageDesktop: string;
  imageMobile: string;
  alt: string;
}

export const PRACTICES: Record<PracticeKey, Practice> = {
  visual: {
    key: 'visual',
    label: 'Визуал',
    href: ROUTES.visual,
    imageDesktop: 'visual/sneakers/cover.jpg',
    imageMobile: 'visual/sneakers/cover.jpg',
    alt: 'Визуал: сетка ленты бренда MCROSS с кроссовками',
  },
  shoots: {
    key: 'shoots',
    label: 'Съемки',
    href: ROUTES.shoots,
    imageDesktop: 'figma/image-2353620bd3fa.png',
    imageMobile: 'shoots/product-cosworker/07.jpg',
    alt: 'Съемки: предметная съемка увлажняющего крема Cosworker',
  },
  reels: {
    key: 'reels',
    label: 'Reels',
    href: ROUTES.reels,
    imageDesktop: 'shoots/makeup-portfolio/04.jpg',
    imageMobile: 'shoots/makeup-portfolio/04.jpg',
    alt: 'Reels: портрет девушки с вечерним макияжем в чёрных перчатках',
  },
  design: {
    key: 'design',
    label: 'Дизайн',
    href: ROUTES.design,
    imageDesktop: 'design/anastasia2/DJmf9gaNhil_01.jpg',
    imageMobile: 'design/anastasia2/DJmf9gaNhil_01.jpg',
    alt: 'Дизайн: пост «Как понять, что ваш опыт и навыки стоят дороже?» для HR-эксперта',
  },
};

/** Порядок плиток (UI_SPEC §3.16): Визуал → Съёмки → Reels → Дизайн */
export const PRACTICE_ORDER: PracticeKey[] = ['visual', 'shoots', 'reels', 'design'];

/**
 * 3 плитки («Другие практики»), по Figma:
 *  desktop — слева направо; средняя — широкая;
 *  mobile — две высокие в ряд + одна горизонтальная (у «Дизайна» горизонтальная — «Съёмки»).
 */
export const THREE_TILE_LAYOUT: Record<PracticeKey, { desktop: PracticeKey[]; mobileRow: PracticeKey[]; mobileWide: PracticeKey }> = {
  visual: { desktop: ['reels', 'shoots', 'design'], mobileRow: ['reels', 'shoots'], mobileWide: 'design' },
  shoots: { desktop: ['visual', 'design', 'reels'], mobileRow: ['visual', 'reels'], mobileWide: 'design' },
  reels: { desktop: ['visual', 'shoots', 'design'], mobileRow: ['visual', 'shoots'], mobileWide: 'design' },
  design: { desktop: ['visual', 'shoots', 'reels'], mobileRow: ['visual', 'reels'], mobileWide: 'shoots' },
};
