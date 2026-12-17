// Данные страницы Reels: assets/video-portfolio/videos.json (83 записи: 81 на Reels + №21, №22 — в кейсе ЛБ, у них on_reels_page=false).
// Порядок блоков (правка автора 2026-12-10): Мероприятия → Экспертные → Тревел-контент → Товарные → Бьюти → Атмосферные → Сценарии.
// Порядок внутри категории — как в макете (Figma 2060:4166): год по убыванию, при равенстве — по номеру.
// Номер в названии блока («03. Тревел-контент») считается по позиции в META; в videos.json поле cat сопоставляется по названию без номера.
import raw from '../../../../assets/video-portfolio/videos.json';

export type CardStyle = 'compact' | 'full' | 'case';

export interface Reel {
  n: number;
  num: string;
  title: string;
  project: string;
  project_id: string;
  portfolio_id: string;
  year: string | null;
  dur: string | null;
  /** ISO 8601 duration для разметки */
  isoDur: string | null;
  badges: string[];
  /** текст описания: часть, видимая визуально (без первой строки-дубля заголовка), и скрытая первая строка */
  desc: string;
  descHidden: string;
  url: string;
  embed: string;
  /** путь постера от assets/ */
  poster: string;
  /** слои с ⚠ в Figma */
  flag?: string;
  /** «Тревел-контент»: короткие / разговорные */
  group?: 'short' | 'voice';
}

export interface ReelCategory {
  id: 'events' | 'expert' | 'travel' | 'product' | 'beauty' | 'atmosphere' | 'scripts';
  /** «01. Мероприятия» — как в Excel и в плашке */
  name: string;
  /** название без номера (чипы, H2 в JSON-LD) */
  short: string;
  subtitle: string;
  /** стиль карточки: 01–06 — compact («титр в кадре»), 07 — case (desktop) / full (mobile) */
  style: 'compact' | 'case';
  reels: Reel[];
  /** «Тревел-контент»: вступление из трёх блоков (Задача / Условия и ограничения / Мой вклад) */
  intro?: { title: string; text: string[] }[];
  /** «Тревел-контент»: ролики делятся на переключаемые группы; reels категории = все группы подряд */
  groups?: ReelGroup[];
}

export interface ReelGroup {
  id: 'short' | 'voice';
  label: string;
  /** описание группы под переключателем */
  note?: string;
  reels: Reel[];
}

// Подзаголовки — из макета Figma (Section / … → Head → Subtitle); «Тревел-контент» — по материалам автора (2026-12-10)
const TRAVEL_INTRO = [
  {
    title: 'Задача',
    text: [
      'Создавать Reels для аудитории девушек 19–40 лет: передавать атмосферу путешествий, формировать желание поехать и раскрывать ценность туров через эмоциональные истории и близкие аудитории ситуации.',
    ],
  },
  {
    title: 'Условия и ограничения',
    text: [
      'У бренда уже был сформирован успешный формат Reels: короткие видео длительностью 3–8 секунд, сочетающие атмосферный видеоряд, цепляющий заголовок и продающий посыл.',
      'Моя задача заключалась в создании разнообразного контента внутри существующей модели.',
      'Исходные материалы предоставлял заказчик: архив из более 5 000 фото и видео. Новые съёмки проводились редко, поэтому основная работа строилась на поиске и переосмыслении уже имеющихся кадров.',
    ],
  },
  {
    title: 'Мой вклад',
    text: [
      'Разработка идей по контент-плану, подбор видеоряда и музыки, монтаж и цветокоррекция.',
      'Отдельно — эксперимент с новым разговорным форматом: три ролика, для которых я самостоятельно разработала сценарии, записала озвучку, подобрала кадры из архива проекта и стоковых библиотек и выполнила монтаж.',
    ],
  },
];

const META: Omit<ReelCategory, 'reels' | 'name'>[] = [
  { id: 'events', short: 'Мероприятия', subtitle: 'Репортажи, свадьбы, мастер-классы, событийные ролики.', style: 'compact' },
  { id: 'expert', short: 'Экспертные видео', subtitle: 'Контент для специалистов, личных брендов и компаний.', style: 'compact' },
  {
    id: 'travel',
    short: 'Тревел-контент',
    subtitle: 'Reels для авторских путешествий и женских туров',
    style: 'compact',
    intro: TRAVEL_INTRO,
  },
  { id: 'product', short: 'Товарные видео', subtitle: 'Демонстрации продуктов, обзоры, контент для маркетплейсов.', style: 'compact' },
  { id: 'beauty', short: 'Бьюти-контент', subtitle: 'Макияж, косметика, бьюти-съёмки.', style: 'compact' },
  { id: 'atmosphere', short: 'Атмосферные Reels', subtitle: 'Эстетичные видео, лайфстайл, предметные и имиджевые съёмки.', style: 'compact' },
  {
    id: 'scripts',
    short: 'Сценарии и креативное продюсирование',
    subtitle: 'Работы, в которых мой вклад связан с идеями, сценариями, визуальными концепциями, техническими заданиями и управлением реализацией.',
    style: 'case',
  },
];

const TRAVEL_GROUPS: Omit<ReelGroup, 'reels'>[] = [
  { id: 'short', label: 'Короткие Reels' },
  {
    id: 'voice',
    label: 'Разговорные Reels',
    note: 'Экспериментальный формат для Pinterest Tours: самостоятельно разрабатывала сценарии, записывала озвучку, подбирала материалы из архива проекта и стоковых библиотек, выполняла монтаж.',
  },
];

interface RawVideo {
  n: number;
  cat: string;
  project: string;
  project_id: string;
  portfolio_id: string;
  title: string;
  url: string;
  b1: string | null;
  b2: string | null;
  desc: string;
  embed: string;
  dur: string | null;
  year: string | null;
  flag?: string;
  on_reels_page?: boolean;
  /** «Тревел-контент»: группа переключателя */
  group?: 'short' | 'voice';
}

/** Описание обрывается в VK на «коман» (№52, ⚠ desc_truncated); в макете текст дописан — берём макет. */
const FIXES: Record<number, (d: string) => string> = {
  52: (d) => (d.endsWith('коман') ? `${d}да по моему ТЗ.` : d),
  // №54: в VK абзацы разделены переводами строк, в данных они схлопнулись в пробелы — как в макете
  54: (d) => d.replace('. Мой вклад:', '.\n\nМой вклад:').replace('видеоряда. Реализация:', 'видеоряда.\n\nРеализация:'),
};

function isoDuration(dur: string | null): string | null {
  if (!dur) return null;
  const parts = dur.split(':').map(Number);
  const [h, m, s] = parts.length === 3 ? parts : [0, parts[0], parts[1]];
  return `PT${h ? `${h}H` : ''}${m}M${s}S`;
}

function toReel(v: RawVideo): Reel {
  let desc = (FIXES[v.n]?.(v.desc) ?? v.desc).trim();
  let descHidden = '';
  // Раздел 06: первая строка описания = заголовок — скрывается только визуально (UI_SPEC §3.18)
  if (desc.startsWith(`${v.title}\n`)) {
    descHidden = v.title;
    desc = desc.slice(v.title.length).replace(/^\s+/, '');
  }
  const num = String(v.n).padStart(2, '0');
  return {
    n: v.n,
    num,
    title: v.title,
    project: v.project,
    project_id: v.project_id, portfolio_id: v.portfolio_id,
    year: v.year,
    dur: v.dur,
    isoDur: isoDuration(v.dur),
    group: v.group,
    badges: [v.b1, v.b2].filter((b): b is string => Boolean(b)),
    desc,
    descHidden,
    url: v.url,
    embed: v.embed,
    poster: `video-portfolio/posters/${num}.jpg`,
    flag: v.flag,
  };
}

const videos = (raw as RawVideo[]).filter((v) => v.on_reels_page !== false);

/** «03. Тревел-контент» → «Тревел-контент»: в videos.json номер — по порядку исходной выгрузки, на сайте — по порядку META */
const rawShort = (cat: string) => cat.replace(/^\d+\.\s*/, '');

export const categories: ReelCategory[] = META.map((m, i) => {
  const name = `${String(i + 1).padStart(2, '0')}. ${m.short}`;
  const reels = videos
    .filter((v) => rawShort(v.cat) === m.short)
    .map(toReel)
    .sort((a, b) => Number(b.year ?? 0) - Number(a.year ?? 0) || a.n - b.n);
  const groups = m.id === 'travel' ? TRAVEL_GROUPS.map((g) => ({ ...g, reels: reels.filter((r) => r.group === g.id) })) : undefined;
  return { ...m, name, reels, groups };
});

export const REELS_URL = 'https://julierez.ru/practice/reels';
export const totalReels = categories.reduce((s, c) => s + c.reels.length, 0);
