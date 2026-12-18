// Страницы sitemap и дата их последнего изменения (SEO_SPEC §5.2): lastmod в sitemap.xml и dateModified в JSON-LD
// берутся отсюда, чтобы совпадать. Дата — последний коммит в git, затронувший исходники страницы (без git — дата сборки).
import { execFileSync } from 'node:child_process';

const VISUAL_SLUGS = ['le-mondo-delif', 'web-designer', 'seller-wb', 'digital-agency', 'sneakers', 'glinka'];

export const ENTRIES: { path: string; priority: string; changefreq: string; src: string[] }[] = [
  { path: '/', priority: '1.0', changefreq: 'monthly', src: ['src/pages/index.astro', 'src/components/home'] },
  { path: '/services', priority: '0.9', changefreq: 'monthly', src: ['src/pages/services.astro', 'src/components/services'] },
  { path: '/cases', priority: '0.9', changefreq: 'monthly', src: ['src/pages/cases.astro', 'src/components/shared-cases'] },
  { path: '/cases/acecase-b2b', priority: '0.8', changefreq: 'monthly', src: ['src/pages/cases/acecase-b2b.astro'] },
  { path: '/cases/acecase-b2c', priority: '0.8', changefreq: 'monthly', src: ['src/pages/cases/acecase-b2c.astro'] },
  { path: '/cases/personal-brand', priority: '0.8', changefreq: 'monthly', src: ['src/pages/cases/personal-brand.astro'] },
  { path: '/approach', priority: '0.7', changefreq: 'monthly', src: ['src/pages/approach.astro', 'src/components/approach'] },
  { path: '/about', priority: '0.7', changefreq: 'monthly', src: ['src/pages/about.astro', 'src/components/about'] },
  { path: '/practice/visual', priority: '0.6', changefreq: 'monthly', src: ['src/pages/practice/visual.astro', 'src/components/visual'] },
  { path: '/practice/shoots', priority: '0.6', changefreq: 'monthly', src: ['src/pages/practice/shoots.astro', 'src/components/shoots'] },
  { path: '/practice/reels', priority: '0.6', changefreq: 'monthly', src: ['src/pages/practice/reels.astro', 'src/components/reels'] },
  { path: '/practice/design', priority: '0.6', changefreq: 'monthly', src: ['src/pages/practice/design.astro', 'src/components/design'] },
  { path: '/practice/design/posts', priority: '0.6', changefreq: 'monthly', src: ['src/pages/practice/design/posts.astro', 'src/components/design'] },
  ...VISUAL_SLUGS.map((s) => ({ path: `/practice/visual/${s}`, priority: '0.5', changefreq: 'yearly', src: ['src/components/visual'] })),
  { path: '/privacy', priority: '0.2', changefreq: 'yearly', src: ['src/pages/privacy.astro', 'src/components/privacy'] },
];

export function lastmod(src: string[]): string {
  try {
    const out = execFileSync('git', ['log', '-1', '--format=%cs', '--', ...src], { encoding: 'utf8' }).trim();
    if (out) return out;
  } catch {
    /* нет git — дата сборки */
  }
  return new Date().toISOString().slice(0, 10);
}

/** Дата последнего изменения канонической страницы, напр. '/about' → '2026-12-17'. */
export function pageLastmod(path: string): string {
  const entry = ENTRIES.find((e) => e.path === path);
  if (!entry) throw new Error(`Страницы ${path} нет в ENTRIES (src/lib/sitemap.ts)`);
  return lastmod(entry.src);
}
