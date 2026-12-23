// Данные раздела «Дизайн»: Stories (хайлайты и кадры) и Посты.
// Порядок клиентов, рубрик и кадров — как в макете Figma (сверено по SHA-1 картинок, 2026-12-09):
// кадры идут по именам файлов, кроме Анастасия HR / s7 — вступление IMG_9269 стоит первым.
// Тексты — 1 в 1 из Figma. Картинки — пути от assets/ (берутся из assets-optimized/).
import shopStories from '../../../../assets/stories/content.json';
import aceCasePosts from '../../../../assets/design/acecase/posts.json';
import aceCaseB2cPosts from '../../../../assets/design/acecase-b2c/posts.json';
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
  id: string;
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
  /** Вписывание кадра в 9:16: contain на bg/viewer (AceCase, Анастасия, риелтор) или cover (магазины) */
  fit: 'contain' | 'cover';
  /** Последний кадр — CTA-карточка поверх размытого фона */
  cta?: StoryCta;
  /** Плашки под кадром: коммуникационная задача и авторство (только новые сторителлинги, см. STORY_AUTHOR) */
  meta?: { task: string; author: string };
};

export type StoryClient = {
  projectId: string;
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
  [1, 'Прогрев — доказательство качества', 'Март 2025'],
  [2, 'Прогрев — работа с возражениями', 'Март 2025'],
  [3, 'Прогрев — социальное доказательство', 'Март 2025'],
  [4, 'Прогрев — ценность бренда', 'Апрель 2025'],
  [5, 'Прогрев — актуализация проблемы', 'Апрель 2025'],
] as const;

const aceCase: StoryClient = {
  projectId: 'acecase',
  key: 'acecase',
  name: 'AceCase 2024-2026',
  altName: 'AceCase',
  avatar: 'design/tg/avatar.jpg',
  highlights: ACE_TITLES.map(([id, title, date], i) => {
    const slides = aceGroup(id);
    const last = i === ACE_TITLES.length - 1;
    return {
      id: `acecase-${id}`,
      slug: `acecase-${id}`,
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

type AnDef = { id: number; title: string; date?: string; slides: string[]; fit: 'contain' | 'cover'; cta?: boolean };
const AN_DEFS: AnDef[] = [
  { id: 3, title: 'Прогрев — актуализация проблемы', date: 'Ноябрь 2024', slides: an(1), fit: 'contain' },
  { id: 4, title: 'Прогрев — личный опыт и экспертность', date: 'Октябрь 2024', slides: an(2), fit: 'contain' },
  { id: 5, title: 'Прогрев — экспертность через разбор кейса', date: '12 декабря 2024', slides: an(3), fit: 'contain' },
  { id: 6, title: 'Прогрев — экспертность через разбор кейса', date: 'Февраль–апрель 2025', slides: an(4), fit: 'contain' },
  { id: 7, title: 'Конверсия — запись на консультацию', date: 'Июнь 2025', slides: an(5), fit: 'contain' },
  { id: 8, title: 'Прогрев — работа с возражениями', date: 'Март 2026', slides: an(6), fit: 'contain' },
  { id: 9, title: 'Прогрев — экспертность через разбор кейса', date: 'Март 2026', slides: anS7, fit: 'contain', cta: true },
];

const AN_AVATAR = 'edits-1208/an-stories/s6/IMG_9267.PNG';
const hrExpert: StoryClient = {
  projectId: 'hr-expert',
  key: 'hr-expert',
  name: 'Личный бренд HR-эксперт 2024-2026',
  altName: 'личного бренда HR-эксперта',
  avatar: AN_AVATAR,
  highlights: AN_DEFS.map((d) => {
    // Сохраняем адреса ранее опубликованных рубрик после удаления первых двух.
    return {
      id: `hr-expert-${d.id}`,
      slug: `hr-expert-${d.id}`,
      title: d.title,
      viewerTitle: HR_INSTAGRAM_HANDLE,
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
  id: number;
  dir: string;
  /** Подпись под кружком хайлайта: «Тип — задача» (как у AceCase и HR-эксперта) */
  title: string;
  /** Название в шапке просмотра */
  viewerTitle: string;
  date: string;
  /** Плашка с коммуникационной задачей — 1 в 1 из ТЗ автора */
  task: string;
};

function metaHighlights(prefix: string, defs: MetaDef[], withMeta = true): Highlight[] {
  return defs.map((d) => {
    const slides = folder(`stories/${d.dir}`);
    return {
      id: `${prefix}-${d.id}`,
      slug: `${prefix}-${d.id}`,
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
  id: 'realtor-1',
  slug: 'realtor-1',
  title: 'Прогрев к курсу',
  viewerTitle: 'Прогрев к курсу',
  date: 'Сентябрь 2024',
  // в макете обложка — последний кадр
  cover: realtorSlides[realtorSlides.length - 1],
  slides: realtorSlides,
  fit: 'contain',
};
const realtorNew = metaHighlights('realtor', [
  {
    id: 2, dir: 'realtor-0731',
    title: 'Прогрев к покупке дома — формирование потребности',
    viewerTitle: 'Прогрев к покупке дома',
    date: '31 июля 2024',
    task: 'Прогрев к покупке дома · Формирование потребности',
  },
  {
    id: 3, dir: 'realtor-0905',
    title: 'Прогрев к курсу — социальное доказательство',
    viewerTitle: 'Прогрев к курсу',
    date: '5 сентября 2024',
    task: 'Прогрев к курсу · Социальное доказательство',
  },
  // плашек под кадром нет (правка автора 2026-12-11)
], false);
const realtor: StoryClient = {
  projectId: 'realtor',
  key: 'realtor',
  name: 'Риелтор по загородной недвижимости 2024',
  altName: 'риелтора по загородной недвижимости',
  // в макете аватар — второй кадр рубрики
  avatar: realtorSlides[1],
  // по хронологии: 31.07 → 05.09 (кейс Марины) → анонс курса (сентябрь 2024)
  highlights: [...realtorNew, realtorOld],
};

// ---------- Клиника превентивной медицины «Превентика» ----------
const clinicHighlights = metaHighlights('clinic', [
  { id: 1, dir: 'clinic-0210', title: 'Прогрев — работа со страхами', date: '10 февраля 2025', task: 'Прогрев · Работа со страхами' },
  { id: 2, dir: 'clinic-0213', title: 'Прогрев — актуализация проблемы', date: '13 февраля 2025', task: 'Прогрев · Актуализация проблемы' },
  { id: 3, dir: 'clinic-0215', title: 'Прогрев — работа с возражениями', date: '15 февраля 2025', task: 'Прогрев · Работа с возражениями' },
  { id: 4, dir: 'clinic-0218', title: 'Продажи — презентация услуги и вовлечение', date: '18 февраля 2025', task: 'Продажи · Презентация услуги и вовлечение' },
  { id: 5, dir: 'clinic-0220', title: 'Прогрев — самодиагностика и вовлечение', date: '20 февраля 2025', task: 'Прогрев · Самодиагностика и вовлечение' },
  {
    id: 6, dir: 'clinic-0222',
    title: 'Прогрев — формирование потребности мужского чекапа',
    date: '22 февраля 2025',
    task: 'Прогрев · Формирование потребности мужского чекапа',
  },
].map((d) => ({ ...d, viewerTitle: 'Превентика' })), false);

const clinic: StoryClient = {
  projectId: 'clinic',
  key: 'clinic',
  name: 'Клиника превентивной медицины «Превентика» 2025',
  altName: 'клиники превентивной медицины «Превентика»',
  // аватар клиники — первый кадр своей рубрики (логотипа отдельным файлом нет), см. storyAvatar()
  avatar: clinicHighlights[0].cover,
  highlights: clinicHighlights,
};

// ---------- Магазины (Тильда): content.json ----------
function shop(key: string, name: string, altName: string): StoryClient {
  const client = shopStories.clients.find(c => c.id === key)!;
  const hs: Highlight[] = client.highlights.map((h) => {
    const slides = h.stories.map((s) => s.file.replace(/^assets\//, ''));
    return {
      id: h.id,
      slug: `${key}-${Number(h.slug.split('-').pop())}`,
      title: noDot(h.title),
      viewerTitle: h.title,
      cover: slides[0],
      slides,
      fit: 'cover' as const,
    };
  });
  return { key, projectId: client.project_id, name, altName, avatar: hs[0].cover, highlights: hs };
}

const ecoFur = shop('ecofur', 'Магазин экошуб Moscowfur 2023', 'магазина экошуб');
const sneakers = shop('sneakers', 'Магазин кроссовок MCROSS 2023', 'магазина кроссовок');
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
  /** Подпись 1:1 (без ника), разметка ВК снята */
  text: string;
  /** Подпись по кускам: link — адрес из разметки ВК [#alias|…|текст], показывается как ссылка, но не кликается */
  caption?: { text: string; link?: boolean }[];
  /** Дата как в макете: «7 июля 2026 г.»; у концептов — «Концепт · 23 декабря 2026 г.» */
  date: string;
  /** Пост не публиковался (учебный концепт) — в date подпись и дата */
  concept?: boolean;
  /** Плашка «Дизайн команды / Мой дизайн» (только AceCase) */
  tag?: string;
  slides: string[];
};

export type PostClient = {
  projectId: string;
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

/** Для alt/заголовков: «пост от 7 июля 2026 г.» или «пост-концепт» */
export const postAbout = (p: Post) => (p.concept ? 'пост-концепт' : `пост от ${p.date}`);

const base = (p: string) => p.split('/').pop()!;

// [#alias|acecase.ru/komplekty|acecase.ru/komplekty] → кусок-ссылка с видимым текстом
const VK_ALIAS = /\[#alias\|[^|\]]*\|([^\]]+)\]/g;
function vkCaption(raw: string) {
  const caption: { text: string; link?: boolean }[] = [];
  let last = 0;
  for (const m of raw.matchAll(VK_ALIAS)) {
    if (m.index > last) caption.push({ text: raw.slice(last, m.index) });
    caption.push({ text: m[1], link: true });
    last = m.index + m[0].length;
  }
  if (last < raw.length) caption.push({ text: raw.slice(last) });
  return { text: caption.map((c) => c.text).join(''), caption: caption.some((c) => c.link) ? caption : undefined };
}

export const POST_CLIENTS: PostClient[] = [
  {
    projectId: 'acecase',
    key: 'acecase-b2c',
    name: 'AceCase B2C',
    handle: 'acecase_ru',
    avatar: 'design/acecase-b2c/avatar.jpg',
    fit: 'cover',
    // учебные концепты (не публиковались): label из posts.json + дата, «Концепт · 23 декабря 2026 г.»
    posts: aceCaseB2cPosts.map((p) => ({
      id: p.id,
      ...vkCaption(p.text),
      date: p.label ? `${p.label} · ${formatDate(p.date)}` : formatDate(p.date),
      concept: !!p.label,
      tag: p.tag,
      slides: p.files.map((f) => `design/acecase-b2c/${base(f)}`),
    })),
  },
  {
    projectId: 'acecase',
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
  {
    projectId: 'hr-expert',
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
];
