// Footer variants builder (A / B / C, desktop + mobile). pluginData 'FOOTLIB'. Requires PL (practice-lib) initialised.
globalThis.FT = (() => {
  const SRC_CARD = '2012:823', SRC_SOC = '2012:828', SRC_BTN = '2012:843';
  const NAV = [['Услуги', '2001:4'], ['Подход', '2001:5'], ['Кейсы', '2004:84'], ['Обо мне', '2001:6']];
  const PRACT = [['Визуал', '2050:3343'], ['Съемки', '2060:4030'], ['Reels', '2060:4166'], ['Дизайн', '2060:5014']];
  const LEGAL = ['Политика конфиденциальности', 'Использование cookie'];
  const st = (m, d) => (m ? 'Mobile/' : '') + d;
  async function card(m, pad, gap) {
    const src = await figma.getNodeByIdAsync(SRC_CARD);
    const c = PL.F('Card', 'VERTICAL', gap, pad); c.fills = JSON.parse(JSON.stringify(src.fills)); c.strokes = JSON.parse(JSON.stringify(src.strokes)); c.strokeWeight = src.strokeWeight; c.strokeAlign = 'INSIDE'; c.strokesIncludedInLayout = false; PL.rad(c, 'radius/card'); return c;
  }
  function outer(name, m) { const o = PL.F(name, 'VERTICAL', 0, m ? [16, 16, 16, 16] : [24, 32, 24, 32]); o.fills = PL.paint('bg/page'); o.counterAxisSizingMode = 'FIXED'; o.resize(m ? 390 : 1440, 100); o.primaryAxisSizingMode = 'AUTO'; return o; }
  async function brand(m, withBtn) {
    const b = PL.F('Brand', 'VERTICAL', 10);
    b.appendChild(await PL.T('Юлия Резниченко', st(m, 'Heading/Footer Name'), 'text/primary', 'Name'));
    b.appendChild(await PL.T('SMM · Контент · Стратегия · Аналитика', st(m, 'Body/S Bold Italic'), 'text/body', 'Disciplines'));
    if (withBtn) { const btn = (await figma.getNodeByIdAsync(SRC_BTN)).createInstance(); btn.name = 'Button / Обсудить задачу'; const sp = PL.F('Spacer', 'VERTICAL', 0, [14, 0, 0, 0]); sp.appendChild(btn); b.appendChild(sp); }
    return b;
  }
  async function socials(size, gap) { const s = (await figma.getNodeByIdAsync(SRC_SOC)).clone(); s.name = 'Socials'; s.itemSpacing = gap; if (size && size !== 59) for (const i of s.children) i.rescale(size / 59); return s; }
  function divider(parent) { const d = figma.createRectangle(); d.name = 'Divider'; d.resize(10, 1); d.fills = PL.paint('text/primary'); d.opacity = 0.08; parent.appendChild(d); d.layoutSizingHorizontal = 'FILL'; return d; }
  async function legal(m, dir) {
    const l = PL.F('Legal', dir || 'HORIZONTAL', dir === 'VERTICAL' ? 8 : 24);
    for (const t of LEGAL) { const x = await PL.T(t, st(m, 'Body/S Regular'), 'text/secondary', 'Link / ' + t); l.appendChild(x); }
    return l;
  }
  async function copyright(m) { return PL.T('© 2026 Юлия Резниченко', st(m, 'Body/S Bold'), 'text/secondary', 'Copyright'); }
  async function toTop(m) {
    const p = PL.F('Button / Наверх', 'HORIZONTAL', 6, m ? [8, 14, 8, 14] : [10, 18, 10, 18]); p.counterAxisAlignItems = 'CENTER';
    p.fills = PL.paint('bg/surface-glass'); p.strokes = PL.paint('border/glass'); p.strokeWeight = 1; p.strokesIncludedInLayout = false; PL.rad(p, 'radius/pill');
    const es = PL.ES('Liquid Glass/Button'); if (es) await p.setEffectStyleIdAsync(es.id);
    p.appendChild(await PL.T('Наверх ↑', st(m, 'Body/S Medium'), 'text/primary', 'Label')); return p;
  }
  async function linkCol(title, items, m, linkable) {
    const c = PL.F('Col / ' + title, 'VERTICAL', m ? 10 : 12);
    c.appendChild(await PL.T(title, st(m, 'Body/S Medium'), 'text/muted', 'Title'));
    for (const [t, id] of items) { const x = await PL.T(t, st(m, 'Body/L Regular'), 'text/primary', 'Link / ' + t); c.appendChild(x); if (linkable && id) await PL.nav(x, id); }
    return c;
  }
  const row = (name, gap) => { const r = PL.F(name, 'HORIZONTAL', gap || 0); r.counterAxisAlignItems = 'CENTER'; return r; };
  function fill(n) { n.layoutSizingHorizontal = 'FILL'; }
  return { NAV, PRACT, LEGAL, card, outer, brand, socials, divider, legal, copyright, toTop, linkCol, row, fill, st };
})();
