// «Практика / Контент» — бенто-сетка из плиток направлений. pluginData 'BENTOLIB'. Требует PL.
// Шаблоны плиток: desktop Bento 2273:16176, mobile Bento 2273:16214 (страница «Кейсы»).
globalThis.BT = (() => {
  const CROP = { 'Визуал': 0.5, 'Съемки': 0.4, 'Дизайн': 0.3, 'Reels': 0.4 };
  const TPL = { d: '2273:16176', m: '2273:16214' };
  async function tpl(kind, m) { const root = await figma.getNodeByIdAsync(m ? TPL.m : TPL.d); return root.findOne(n => n.name === 'Tile / ' + kind); }
  async function fit(t, kind) {
    const f = t.fills.find(x => x.type === 'IMAGE'); const sz = await figma.getImageByHash(f.imageHash).getSizeAsync();
    const s = (t.height / t.width) * (sz.width / sz.height); let tf;
    if (s <= 1) { const c = CROP[kind] || 0.5; const ty = Math.max(0, Math.min(1 - s, c - s / 2)); tf = [[1, 0, 0], [0, s, ty]]; }
    else { const sx = 1 / s; tf = [[sx, 0, (1 - sx) / 2], [0, 1, 0]]; }
    t.fills = [{ type: 'IMAGE', scaleMode: 'CROP', imageHash: f.imageHash, imageTransform: tf }];
  }
  async function tile(kind, w, h, m, reactions) {
    const t = (await tpl(kind, m)).clone(); t.resize(Math.round(w), Math.round(h)); await fit(t, kind);
    const inset = m ? 12 : 16; const ic = t.findOne(n => n.name === 'Icon / Format'); ic.x = inset; ic.y = inset;
    const p = t.findOne(n => n.name === 'Label'); const lk = p.findOne(n => n.name === 'Link');
    await figma.loadFontAsync(lk.fontName); lk.characters = w < 230 ? '↗' : 'Посмотреть ↗';
    p.resize(Math.min(w - 2 * inset, m ? 9999 : 300), p.height); p.x = inset; p.y = Math.round(h - p.height - inset);
    if (reactions) await t.setReactionsAsync(reactions);
    return t;
  }
  // kinds: массив направлений в порядке показа; react: {kind: reactions}
  async function desktop(kinds, W, H, react) {
    const g = figma.createFrame(); g.name = 'Bento / Практика'; g.fills = []; g.clipsContent = false; g.resize(W, H); const G = 20;
    if (kinds.length === 4) { // tall | 2 stacked | tall
      const c0 = Math.round(W * 0.313), c2 = Math.round(W * 0.284), c1 = W - c0 - c2 - 2 * G, h2 = (H - G) / 2;
      const tall = kinds.filter(k => k === 'Визуал' || k === 'Reels'), wide = kinds.filter(k => !tall.includes(k));
      const L = [[tall[0], 0, 0, c0, H], [wide[0], c0 + G, 0, c1, h2], [wide[1], c0 + G, h2 + G, c1, h2], [tall[1], c0 + c1 + 2 * G, 0, c2, H]];
      for (const [k, x, y, w, h] of L) { const t = await tile(k, w, h, false, react[k]); g.appendChild(t); t.x = x; t.y = y; }
    } else { // 3: tall | 2 stacked
      const tallK = kinds.find(k => k === 'Визуал') || kinds.find(k => k === 'Reels') || kinds[0]; const rest = kinds.filter(k => k !== tallK);
      const c0 = Math.round(W * 0.36), c1 = W - c0 - G, h2 = (H - G) / 2;
      const L = [[tallK, 0, 0, c0, H], [rest[0], c0 + G, 0, c1, h2], [rest[1], c0 + G, h2 + G, c1, h2]];
      for (const [k, x, y, w, h] of L) { const t = await tile(k, w, h, false, react[k]); g.appendChild(t); t.x = x; t.y = y; }
    }
    return g;
  }
  async function mobile(kinds, W, react) {
    const G = 12; const b = PL.F('Bento / Практика — Mobile', 'VERTICAL', G); b.counterAxisSizingMode = 'FIXED'; b.resize(W, 100);
    const tallK = kinds.filter(k => k === 'Визуал' || k === 'Reels'); const wideK = kinds.filter(k => !tallK.includes(k));
    let top = tallK.slice(0, 2); let rest = wideK; if (top.length < 2) { top.push(rest[0]); rest = rest.slice(1); }
    const r = PL.F('Row', 'HORIZONTAL', G); b.appendChild(r); r.layoutSizingHorizontal = 'FILL';
    for (const k of top) { const t = await tile(k, (W - G) / 2, 250, true, react[k]); r.appendChild(t); }
    for (const k of rest) { const t = await tile(k, W, 170, true, react[k]); b.appendChild(t); t.layoutSizingHorizontal = 'FILL'; }
    return b;
  }
  return { desktop, mobile, tile, fit };
})();
