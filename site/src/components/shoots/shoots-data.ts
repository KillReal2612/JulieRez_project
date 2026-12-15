// Данные страницы «Съемки»: assets/shoots/content.json (источник — Тильда, порядок и обложки как в Figma 2060:4030).
import content from '../../../../assets/shoots/content.json';

export interface ShootImage {
  /** путь от assets/ (для Img) */
  src: string;
  /** пропорция w/h — по ней считается ширина кадра в ленте */
  ratio: number;
  width: number;
  height: number;
  /** подпись-плашка на кадре («До» / «После» в сравнении каталога) */
  label?: string;
  /** индивидуальное alt (галерея ретуши: имя модели и номер кадра) */
  alt?: string;
}

export interface Shoot {
  slug: string;
  title: string;
  category: 'Съемки' | 'Предметные фото';
  /** текст в модалке (только Cosworker), переносы строк сохраняются */
  text: string;
  /** фото со съёмки (бэкстейдж) рядом с текстом и строка после него («Зато какой результат! ↘») — только каталог кроссовок */
  backstage?: { src: string; alt: string; ratio: number };
  textAfter?: string;
  images: ShootImage[];
  cover: ShootImage;
  coverIndex: number;
  /** id карточки-якоря для чипов (SEO_SPEC §1.2): первая карточка группы */
  anchor?: 'shoots' | 'product-photo';
}

/** Порядок карточек — как в макете: 2 «Съемки», затем 3 «Предметные фото» */
export const shoots: Shoot[] = content.projects.map((p, i, all) => {
  const images = p.images.map((im) => ({
    src: im.file.replace(/^assets\//, ''),
    ratio: im.size[0] / im.size[1],
    width: im.size[0],
    height: im.size[1],
    label: (im as { label?: string }).label,
    alt: (im as { alt?: string }).alt,
  }));
  const category = p.category as Shoot['category'];
  const firstOfGroup = all.findIndex((x) => x.category === p.category) === i;
  return {
    slug: p.slug,
    title: p.title,
    category,
    text: p.text,
    backstage: (p as { backstage?: { file: string; size: number[]; alt: string } }).backstage
      ? {
          src: (p as any).backstage.file.replace(/^assets\//, ''),
          alt: (p as any).backstage.alt,
          ratio: (p as any).backstage.size[0] / (p as any).backstage.size[1],
        }
      : undefined,
    textAfter: (p as { text_after?: string }).text_after,
    images,
    cover: images[p.cover_index],
    coverIndex: p.cover_index,
    anchor: firstOfGroup ? (category === 'Съемки' ? 'shoots' : 'product-photo') : undefined,
  };
});

export const SHOOTS_URL = 'https://julierez.ru/practice/shoots';
