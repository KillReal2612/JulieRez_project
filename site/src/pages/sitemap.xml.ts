// sitemap.xml (SEO_SPEC §5.2): только канонические индексируемые URL, priority/changefreq по таблице.
// lastmod — дата последнего коммита в git, затронувшего исходники страницы (иначе — дата сборки).
import type { APIRoute } from 'astro';
import { execFileSync } from 'node:child_process';
import { SITE_URL } from '@/data/site';

const VISUAL_SLUGS = ['le-mondo-delif', 'web-designer', 'seller-wb', 'digital-agency', 'sneakers', 'glinka'];

const ENTRIES: { path: string; priority: string; changefreq: string; src: string[] }[] = [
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

function lastmod(src: string[]): string {
  try {
    const out = execFileSync('git', ['log', '-1', '--format=%cs', '--', ...src], { encoding: 'utf8' }).trim();
    if (out) return out;
  } catch {
    /* нет git — дата сборки */
  }
  return new Date().toISOString().slice(0, 10);
}

export const GET: APIRoute = () => {
  const urls = ENTRIES.map(
    (e) =>
      `  <url>\n    <loc>${new URL(e.path, SITE_URL).href}</loc>\n    <lastmod>${lastmod(e.src)}</lastmod>\n    <changefreq>${e.changefreq}</changefreq>\n    <priority>${e.priority}</priority>\n  </url>`,
  ).join('\n');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
