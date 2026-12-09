// Аудит внутренних ссылок: обходит сайт (dev-сервер или preview), строит граф ссылок,
// находит страницы без входящих ссылок (сироты), труднодоступные (нет в шапке/футере, мало входящих),
// битые ссылки и якоря. Запуск: node scripts/audit-links.mjs [http://127.0.0.1:4321]
const BASE = process.argv[2] ?? 'http://127.0.0.1:4321';

// Все страницы сайта (SEO_SPEC §1.2) — сироты ищутся относительно этого списка
const PAGES = [
  '/', '/services', '/approach', '/cases', '/cases/acecase-b2b', '/cases/acecase-b2c', '/cases/personal-brand',
  '/about', '/practice/visual', '/practice/visual/le-mondo-delif', '/practice/visual/web-designer',
  '/practice/visual/seller-wb', '/practice/visual/digital-agency', '/practice/visual/sneakers', '/practice/visual/glinka',
  '/practice/shoots', '/practice/reels', '/practice/design', '/practice/design/posts', '/privacy',
];

const norm = (href, from) => {
  const u = new URL(href, BASE + from);
  if (u.origin !== new URL(BASE).origin) return null;
  const path = u.pathname.replace(/\.html$/, '').replace(/\/+$/, '') || '/';
  return { path, hash: u.hash.slice(1), search: u.search };
};

function regions(html) {
  const header = html.match(/<header class="site-header"[\s\S]*?<\/header>/)?.[0] ?? '';
  const footer = html.match(/<footer class="footer"[\s\S]*?<\/footer>/)?.[0] ?? '';
  const form = html.match(/<section class="contact"[\s\S]*?<\/section>/)?.[0] ?? '';
  const main = html.replace(header, '').replace(footer, '').replace(form, '');
  return { header, footer, form, main };
}

const hrefs = (html) => [...html.matchAll(/<a\b[^>]*?\shref="([^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, '&'));
const ids = (html) => new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));

const pages = new Map(); // path -> { status, ids }
const incoming = new Map(PAGES.map((p) => [p, []])); // path -> [{from, where, hash}]
const broken = [];
const queue = [...PAGES];
const seen = new Set();

while (queue.length) {
  const path = queue.shift();
  if (seen.has(path)) continue;
  seen.add(path);
  const res = await fetch(BASE + path, { redirect: 'manual' });
  const html = res.status === 200 ? await res.text() : '';
  pages.set(path, { status: res.status, ids: ids(html) });
  if (!html) continue;
  const r = regions(html);
  for (const [where, chunk] of Object.entries(r)) {
    for (const href of hrefs(chunk)) {
      if (/^(mailto:|tel:|https?:\/\/(?!127\.0\.0\.1|localhost))/.test(href)) continue;
      const t = norm(href, path);
      if (!t) continue;
      if (!incoming.has(t.path)) incoming.set(t.path, []);
      if (t.path !== path) incoming.get(t.path).push({ from: path, where, hash: t.hash });
      else if (t.hash && !ids(html).has(t.hash)) broken.push(`${path}#${t.hash} — нет id (ссылка на той же странице, ${where})`);
      if (!seen.has(t.path)) queue.push(t.path);
    }
  }
}

// битые ссылки и якоря
for (const [to, list] of incoming) {
  const p = pages.get(to);
  if (!p) continue;
  if (p.status >= 400) broken.push(`${to} → HTTP ${p.status} (из ${[...new Set(list.map((l) => l.from))].join(', ')})`);
  const missing = new Map();
  for (const l of list) if (l.hash && p.status === 200 && !p.ids.has(l.hash)) {
    const k = `${to}#${l.hash}`;
    if (!missing.has(k)) missing.set(k, new Set());
    missing.get(k).add(`${l.where}`);
    missing.get(k).count = (missing.get(k).count ?? 0) + 1;
  }
  for (const [k, w] of missing) broken.push(`${k} — нет id на странице (ссылок: ${w.count}, где: ${[...w].join(', ')})`);
}

console.log('\n== Входящие ссылки по страницам ==');
for (const path of PAGES) {
  const list = incoming.get(path) ?? [];
  const fromPages = new Set(list.filter((l) => l.from !== path).map((l) => l.from));
  const inHeader = list.some((l) => l.where === 'header');
  const inFooter = list.some((l) => l.where === 'footer');
  const bodyFrom = [...new Set(list.filter((l) => l.where === 'main' && l.from !== path).map((l) => l.from))];
  const flag = fromPages.size === 0 ? 'СИРОТА' : !inHeader && !inFooter && bodyFrom.length <= 1 ? 'ТРУДНОДОСТУПНА' : !inHeader ? 'нет в шапке' : '';
  console.log(
    `${flag.padEnd(14)} ${path.padEnd(34)} страниц-источников: ${String(fromPages.size).padStart(2)} | шапка: ${inHeader ? 'да' : '—'} | футер: ${inFooter ? 'да' : '—'} | из контента: ${bodyFrom.join(', ') || '—'}`,
  );
}

const extra = [...incoming.keys()].filter((p) => !PAGES.includes(p));
console.log('\n== Ссылки на адреса вне списка страниц ==\n' + (extra.map((p) => `${p} (HTTP ${pages.get(p)?.status})`).join('\n') || '—'));
console.log('\n== Битые ссылки и якоря ==\n' + (broken.join('\n') || '—'));
