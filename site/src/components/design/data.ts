// Данные раздела «Дизайн»: Stories (хайлайты и кадры) и Посты.
// Порядок клиентов, рубрик и кадров — как в макете Figma (сверено по SHA-1 картинок, 2026-12-09):
// кадры идут по именам файлов, кроме Анастасия HR / s7 — вступление IMG_9269 стоит первым.
// Тексты — 1 в 1 из Figma. Картинки — пути от assets/ (берутся из assets-optimized/).
import shopStories from '../../../../assets/stories/content.json';
import aceCasePosts from '../../../../assets/design/acecase/posts.json';
import anastasiaPosts from '../../../../assets/design/anastasia2/posts.json';
import { HR_INSTAGRAM_HANDLE, HR_INSTAGRAM_URL } from '@/data/site';

/** Все файлы сторис/постов (ключи glob — пути в assets-optimized), только имена — без загрузки самих картинок */
const KEYS = Object.keys(
  import.meta.glob('../../../../assets-optimized/{stories,edits-1208,design}/**/*.{jpg,jpeg,JPG,JPEG,png,PNG,webp}'),
).map((k) => k.replace('../../../../assets-optimized/', ''));

/** Файлы папки по именам (без вложенных), путь от assets/ */
function folder(dir: string, only?: (name: string) => boolean): string[] {
  const prefix = dir.endsWith('/') ? dir : dir + '/';
  return KEYS.filter((k) => k.startsWith(prefix) && !k.slice(prefix.length).includes('/'))
    .filter((k) => (only ? only(k.slice(prefix.length)) : true))
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

export type StoryCta = {
  /** Заголовок, текст, подпись ссылки и сноска — 1 в 1 из Figma */
  title: string;
  text: string;
  label: string;
  href: string;
  icon: 'telegram' | 'instagram';
  note: string;
  /** Размытый фон CTA-кадра */
  background: string;
  /** Затемнение фона (у Анастасии 28 %, у AceCase нет) */
  dim: boolean;
};

export type Highlight = {
  /** Уникальный slug рубрики: идёт в ?story= */
  slug: string;
  /** Подпись под кружком хайлайта */
  title: string;
  /** Заголовок в шапке просмотра (у магазинов — название рубрики, у остальных — ник) */
  viewerTitle: string;
  /** Дата рубрики в шапке просмотра (opacity .7) */
  date?: string;
  /** Обложка хайлайта (по умолчанию — первый кадр) */
  cover: string;
  /** Кадры по порядку */
  slides: string[];
  /** Вписывание кадра в 9:16: contain на bg/viewer (AceCase, Анастасия, риелтор) или cover (магазины, «Команда», «Реклама») */
  fit: 'contain' | 'cover';
  /** Последний кадр — CTA-карточка поверх размытого фона */
  cta?: StoryCta;
  /** Плашки под кадром: коммуникационная задача и авторство (только новые сторителлинги, см. STORY_AUTHOR) */
  meta?: { task: string; author: string };
};

export type StoryClient = {
  key: string;
  /** Название клиента в карточке (H2) */
  name: string;
  /** Для alt: «Сторис {genitive}, рубрика …» */
  altName: string;
  /** Аватар в шапке просмотра */
  avatar: string;
  highlights: Highlight[];
};

const noDot = (s: string) => s.replace(/\.$/, '');

// ---------- AceCase ----------
const aceFiles = folder('stories/acecase2');
const aceGroup = (n: number) => aceFiles.filter((f) => f.split('/').pop()!.startsWith(`s${n}_`));
const ACE_TITLES = [
  ['Прогрев — доказательство качества', 'Март 2025'],
  ['Прогрев — работа с возражениями', 'Март 2025'],
  ['Прогрев — социальное доказательство', 'Март 2025'],
  ['Прогрев — ценность бренда', 'Апрель 2025'],
  ['Прогрев — актуализация проблемы', 'Апрель 2025'],
] as const;

const aceCase: StoryClient = {
  key: 'acecase',
  name: 'AceCase 2024-2026',
  altName: 'AceCase',
  avatar: 'design/tg/avatar.jpg',
  highlights: ACE_TITLES.map(([title, date], i) => {
    const slides = aceGroup(i + 1);
    const last = i === ACE_TITLES.length - 1;
    return {
      slug: `acecase-${i + 1}`,
      title,
      viewerTitle: 'acecase_opt',
      date,
      cover: slides[0],
      slides,
      fit: 'contain' as const,
      cta: last
        ? {
            title: 'Больше моих сторителлингов — в аккаунте AceCase',
            text: 'Все истории собраны в разделе «Публикации».',
            label: 'Смотреть в Telegram',
            href: 'https://t.me/acecase_opt/s/293',
            icon: 'telegram' as const,
            note: 'Мои работы по сторис — с первых публикаций до 29 мая 2026 года.',
            background: aceFiles.find((f) => f.includes('s6_24'))!,
            dim: false,
          }
        : undefined,
    };
  }),
};

// ---------- Личный бренд HR-эксперт (Анастасия) ----------
const an = (s: number) => folder(`edits-1208/an-stories/s${s}`);
const anS7 = (() => {
  const all = an(7);
  const lead = all.find((f) => f.endsWith('IMG_9269.PNG'))!;
  return [lead, ...all.filter((f) => f !== lead)];
})();

type AnDef = { title: string; date?: string; slides: string[]; fit: 'contain' | 'cover'; cta?: boolean };
const AN_DEFS: AnDef[] = [
  { title: 'Команда', slides: ['figma/image-0a6c64f43a6b.png', 'figma/image-5c1bca97af76.png', 'figma/image-d07561deae4a.png'], fit: 'cover' },
  {
    title: 'Реклама',
    slides: [
      'figma/image-f245a0c38726.jpg',
      'figma/image-779b8af40d31.png',
      'figma/image-58397e34c184.jpg',
      'figma/image-c7d84bee93a4.jpg',
      'figma/image-fddc78f34498.jpg',
    ],
    fit: 'cover',
  },
  { title: 'Прогрев — актуализация проблемы', date: 'Ноябрь 2024', slides: an(1), fit: 'contain' },
  { title: 'Прогрев — личный опыт и экспертность', date: 'Октябрь 2024', slides: an(2), fit: 'contain' },
  { title: 'Прогрев — экспертность через разбор кейса', date: '12 декабря 2024', slides: an(3), fit: 'contain' },
  { title: 'Прогрев — экспертность через разбор кейса', date: 'Февраль–апрель 2025', slides: an(4), fit: 'contain' },
  { title: 'Конверсия — запись на консультацию', date: 'Июнь 2025', slides: an(5), fit: 'contain' },
  { title: 'Прогрев — работа с возражениями', date: 'Март 2026', slides: an(6), fit: 'contain' },
  { title: 'Прогрев — экспертность через разбор кейса', date: 'Март 2026', slides: anS7, fit: 'contain', cta: true },
];

const AN_AVATAR = 'edits-1208/an-stories/s6/IMG_9267.PNG';
const hrExpert: StoryClient = {
  key: 'hr-expert',
  name: 'Личный бренд HR-эксперт 2024-2026',
  altName: 'личного бренда HR-эксперта',
  avatar: AN_AVATAR,
  highlights: AN_DEFS.map((d, i) => {
    const plain = !d.date; // «Команда» / «Реклама»: в шапке название рубрики, без даты
    return {
      slug: `hr-expert-${i + 1}`,
      title: d.title,
      viewerTitle: plain ? d.title : HR_INSTAGRAM_HANDLE,
      date: d.date,
      cover: d.slides[0],
      slides: d.slides,
      fit: d.fit,
      cta: d.cta
        ? {
            title: 'Больше моих сторителлингов — в аккаунте эксперта',
            text: 'Все истории собраны в разделе «Актуальные».',
            label: 'Смотреть в Instagram*',
            href: HR_INSTAGRAM_URL,
            icon: 'instagram' as const,
            note: 'Мои работы по сторис — с 1 сентября 2024 до 31 марта 2026 года.',
            background: 'edits-1208/an-cta-bg.jpg',
            dim: true,
          }
        : undefined,
    };
  }),
};

// ---------- Сторителлинги с плашками (риелтор, клиника «Превентика») ----------
/** Плашка авторства под кадром */
const STORY_AUTHOR = 'Текст и дизайн · мои';

type MetaDef = {
  /** Папка кадров в assets/stories/ (кадры по номерам файлов: 1, 2, 3 …) */
  dir: string;
  /** Подпись под кружком хайлайта: «Тип — задача» (как у AceCase и HR-эксперта) */
  title: string;
  /** Название в шапке просмотра */
  viewerTitle: string;
  date: string;
  /** Плашка с коммуникационной задачей — 1 в 1 из ТЗ автора */
  task: string;
};

function metaHighlights(prefix: string, startAt: number, defs: MetaDef[], withMeta = true): Highlight[] {
  return defs.map((d, i) => {
    const slides = folder(`stories/${d.dir}`);
    return {
      slug: `${prefix}-${startAt + i}`,
      title: d.title,
      viewerTitle: d.viewerTitle,
      date: d.date,
      cover: slides[0],
      slides,
      // кадры 9:16 показываем целиком, без обрезки
      fit: 'contain' as const,
      meta: withMeta ? { task: d.task, author: STORY_AUTHOR } : undefined,
    };
  });
}

// ---------- Риелтор ----------
const realtorSlides = folder('edits-1208/realtor');
const realtorOld: Highlight = {
  slug: 'realtor-1',
  title: 'Прогрев к курсу',
  viewerTitle: 'Прогрев к курсу',
  date: 'Сентябрь 2024',
  // в макете обложка — последний кадр
  cover: realtorSlides[realtorSlides.length - 1],
  slides: realtorSlides,
  fit: 'contain',
};
const realtorNew = metaHighlights('realtor', 2, [
  {
    dir: 'realtor-0731',
    title: 'Прогрев к покупке дома — формирование потребности',
    viewerTitle: 'Прогрев к покупке дома',
    date: '31 июля 2024',
    task: 'Прогрев к покупке дома · Формирование потребности',
  },
  {
    dir: 'realtor-0905',
    title: 'Прогрев к курсу — социальное доказательство',
    viewerTitle: 'Прогрев к курсу',
    date: '5 сентября 2024',
    task: 'Прогрев к курсу · Социальное доказательство',
  },
  // плашек под кадром нет (правка автора 2026-12-11)
], false);
const realtor: StoryClient = {
  key: 'realtor',
  name: 'Риелтор по загородной недвижимости 2024',
  altName: 'риелтора по загородной недвижимости',
  // в макете аватар — второй кадр рубрики
  avatar: realtorSlides[1],
  // по хронологии: 31.07 → 05.09 (кейс Марины) → анонс курса (сентябрь 2024)
  highlights: [...realtorNew, realtorOld],
};

// ---------- Клиника превентивной медицины «Превентика» ----------
const clinicHighlights = metaHighlights('clinic', 1, [
  { dir: 'clinic-0210', title: 'Прогрев — работа со страхами', date: '10 февраля 2025', task: 'Прогрев · Работа со страхами' },
  { dir: 'clinic-0213', title: 'Прогрев — актуализация проблемы', date: '13 февраля 2025', task: 'Прогрев · Актуализация проблемы' },
  { dir: 'clinic-0215', title: 'Прогрев — работа с возражениями', date: '15 февраля 2025', task: 'Прогрев · Работа с возражениями' },
  { dir: 'clinic-0218', title: 'Продажи — презентация услуги и вовлечение', date: '18 февраля 2025', task: 'Продажи · Презентация услуги и вовлечение' },
  { dir: 'clinic-0220', title: 'Прогрев — самодиагностика и вовлечение', date: '20 февраля 2025', task: 'Прогрев · Самодиагностика и вовлечение' },
  {
    dir: 'clinic-0222',
    title: 'Прогрев — формирование потребности мужского чекапа',
    date: '22 февраля 2025',
    task: 'Прогрев · Формирование потребности мужского чекапа',
  },
].map((d) => ({ ...d, viewerTitle: 'Превентика' })), false);

const clinic: StoryClient = {
  key: 'clinic',
  name: 'Клиника превентивной медицины «Превентика» 2025',
  altName: 'клиники превентивной медицины «Превентика»',
  // аватар клиники — первый кадр своей рубрики (логотипа отдельным файлом нет), см. storyAvatar()
  avatar: clinicHighlights[0].cover,
  highlights: clinicHighlights,
};

// ---------- Магазины (Тильда): content.json ----------
function shop(key: string, idx: number, name: string, altName: string): StoryClient {
  const client = shopStories.clients[idx];
  const hs: Highlight[] = client.highlights.map((h, i) => {
    const slides = h.stories.map((s) => s.file.replace(/^assets\//, ''));
    return {
      slug: `${key}-${i + 1}`,
      title: noDot(h.title),
      viewerTitle: h.title,
      cover: slides[0],
      slides,
      fit: 'cover' as const,
    };
  });
  return { key, name, altName, avatar: hs[0].cover, highlights: hs };
}

const ecoFur = shop('ecofur', 0, 'Магазин экошуб Moscowfur 2023', 'магазина экошуб');
const sneakers = shop('sneakers', 1, 'Магазин кроссовок MCROSS 2023', 'магазина кроссовок');
// avatar у магазинов — по-рубрично (первый кадр своей рубрики), см. storyAvatar()

export const STORY_CLIENTS: StoryClient[] = [aceCase, hrExpert, realtor, clinic, ecoFur, sneakers];

/** Аватар в шапке просмотра: у магазинов, клиники, «Команды» и «Рекламы» — первый кадр рубрики, у остальных — аватар аккаунта */
export function storyAvatar(client: StoryClient, h: Highlight): string {
  return ['ecofur', 'sneakers', 'clinic'].includes(client.key) || (client.key === 'hr-expert' && !h.date) ? h.cover : client.avatar;
}

// ---------- Посты ----------
const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
function formatDate(iso: string): string {
  const d = new Date(iso);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()} г.`;
}

export type Post = {
  id: string;
  /** Подпись 1:1 (без ника) */
  text: string;
  /** Дата как в макете: «7 июля 2026 г.» */
  date: string;
  /** Плашка «Дизайн команды / Мой дизайн» (только AceCase) */
  tag?: string;
  slides: string[];
};

export type PostClient = {
  key: string;
  name: string;
  handle: string;
  avatar: string;
  /** Абзац над сеткой (AceCase) */
  description?: string;
  /** Слайды: contain на bg/viewer (AceCase 3:4) или cover (Анастасия 4:5) */
  fit: 'contain' | 'cover';
  posts: Post[];
};

const base = (p: string) => p.split('/').pop()!;

export const POST_CLIENTS: PostClient[] = [
  {
    key: 'anastasia',
    name: 'Личный бренд Анастасия HR',
    handle: HR_INSTAGRAM_HANDLE,
    avatar: 'figma/image-a25415edcf53.jpg',
    fit: 'cover',
    posts: anastasiaPosts.map((p) => ({
      id: p.code,
      text: p.text,
      date: p.date,
      slides: p.files.map((f) => `design/anastasia2/${base(f)}`),
    })),
  },
  {
    key: 'acecase',
    name: 'AceCase B2B',
    handle: 'acecase_opt',
    avatar: 'design/tg/avatar.jpg',
    description:
      'Все тексты и сценарии каруселей написаны мной. Часть визуальных материалов оформляла самостоятельно, остальные — дизайнер в команде по моему техническому заданию.',
    fit: 'contain',
    posts: aceCasePosts.map((p, i) => ({
      id: String(p.id),
      text: p.text,
      date: formatDate(p.date),
      // макет: первые девять постов (702 … 517) — «Дизайн команды», остальные — «Мой дизайн»
      tag: i < 9 ? 'Дизайн команды' : 'Мой дизайн',
      slides: p.files.map((f) => `design/acecase/${base(f)}`),
    })),
  },
];
