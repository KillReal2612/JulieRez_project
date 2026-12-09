// Данные страницы Reels: assets/video-portfolio/videos.json (54 записи: 52 на Reels + №21, №22 — в кейсе ЛБ, у них on_reels_page=false).
// Порядок внутри категории — как в макете (Figma 2060:4166): год по убыванию, при равенстве — по номеру.
import raw from '../../../../assets/video-portfolio/videos.json';

export type CardStyle = 'compact' | 'full' | 'case';

export interface Reel {
  n: number;
  num: string;
  title: string;
  project: string;
  year: string | null;
  dur: string;
  /** ISO 8601 duration для разметки */
  isoDur: string;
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
}

export interface ReelCategory {
  id: 'events' | 'expert' | 'beauty' | 'product' | 'atmosphere' | 'scripts';
  /** «01. Мероприятия» — как в Excel и в плашке */
  name: string;
  /** название без номера (чипы, H2 в JSON-LD) */
  short: string;
  subtitle: string;
  /** стиль карточки: 01–05 — compact («титр в кадре»), 06 — case (desktop) / full (mobile) */
  style: 'compact' | 'case';
  reels: Reel[];
}

// Подзаголовки — из макета Figma (Section / … → Head → Subtitle)
const META: Omit<ReelCategory, 'reels' | 'name'>[] = [
  { id: 'events', short: 'Мероприятия', subtitle: 'Репортажи, свадьбы, мастер-классы, событийные ролики.', style: 'compact' },
  { id: 'expert', short: 'Экспертные видео', subtitle: 'Контент для специалистов, личных брендов и компаний.', style: 'compact' },
  { id: 'beauty', short: 'Бьюти-контент', subtitle: 'Макияж, косметика, бьюти-съёмки.', style: 'compact' },
  { id: 'product', short: 'Товарные видео', subtitle: 'Демонстрации продуктов, обзоры, контент для маркетплейсов.', style: 'compact' },
  { id: 'atmosphere', short: 'Атмосферные Reels', subtitle: 'Эстетичные видео, лайфстайл, предметные и имиджевые съёмки.', style: 'compact' },
  {
    id: 'scripts',
    short: 'Сценарии и креативное продюсирование',
    subtitle: 'Работы, в которых мой вклад связан с идеями, сценариями, визуальными концепциями, техническими заданиями и управлением реализацией.',
    style: 'case',
  },
];

interface RawVideo {
  n: number;
  cat: string;
  project: string;
  title: string;
  url: string;
  b1: string | null;
  b2: string | null;
  desc: string;
  embed: string;
  dur: string;
  year: string | null;
  flag?: string;
  on_reels_page?: boolean;
}

/** Описание обрывается в VK на «коман» (№52, ⚠ desc_truncated); в макете текст дописан — берём макет. */
const FIXES: Record<number, (d: string) => string> = {
  52: (d) => (d.endsWith('коман') ? `${d}да по моему ТЗ.` : d),
  // №54: в VK абзацы разделены переводами строк, в данных они схлопнулись в пробелы — как в макете
  54: (d) => d.replace('. Мой вклад:', '.\n\nМой вклад:').replace('видеоряда. Реализация:', 'видеоряда.\n\nРеализация:'),
};

function isoDuration(dur: string): string {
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
    year: v.year,
    dur: v.dur,
    isoDur: isoDuration(v.dur),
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

export const categories: ReelCategory[] = META.map((m, i) => {
  const name = `${String(i + 1).padStart(2, '0')}. ${m.short}`;
  const reels = videos
    .filter((v) => v.cat === name)
    .map(toReel)
    .sort((a, b) => Number(b.year ?? 0) - Number(a.year ?? 0) || a.n - b.n);
  return { ...m, name, reels };
});

export const REELS_URL = 'https://julierez.ru/practice/reels';
export const totalReels = categories.reduce((s, c) => s + c.reels.length, 0);
