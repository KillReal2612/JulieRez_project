// sitemap.xml (SEO_SPEC §5.2): только канонические индексируемые URL, priority/changefreq по таблице.
// lastmod — src/lib/sitemap.ts (та же дата идёт в dateModified JSON-LD).
import type { APIRoute } from 'astro';
import { SITE_URL } from '@/data/site';
import { ENTRIES, lastmod } from '@/lib/sitemap';

export const GET: APIRoute = () => {
  const urls = ENTRIES.map(
    (e) =>
      `  <url>\n    <loc>${new URL(e.path, SITE_URL).href}</loc>\n    <lastmod>${lastmod(e.src)}</lastmod>\n    <changefreq>${e.changefreq}</changefreq>\n    <priority>${e.priority}</priority>\n  </url>`,
  ).join('\n');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
