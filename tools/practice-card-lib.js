// Practice Card (Визуал / Съёмки / Reels / Дизайн) — social-media styled navigation cards.
// pluginData 'PCLIB'. Requires PL (practice-lib) initialised.
globalThis.PC = (() => {
  const SRC = {
    vis: ['I2050:3375;2050:3125', 'I2050:3363;2050:3125', 'I2101:14878;2050:3125', 'I2105:16563;2050:3125', 'I2050:3381;2050:3125', 'I2050:3369;2050:3125'],
    shoot: ['I2060:4124;2050:3125', 'I2060:4130;2050:3125'],
    reels: ['2060:4282', '2060:4262', '2060:4278'],
    rings: ['I2151:30510;2060:3888', 'I2080:14246;2060:3888', 'I2080:14267;2060:3888', 'I2060:5112;2060:3888'],
    posts: ['2142:29025', '2142:29028', '2142:29031'],
  };
  const ICON = {
    'Визуал': '<svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg"><rect x="2" y="2" width="16" height="16" rx="3.5" stroke="#111" stroke-width="1.6"/><path d="M7.3 2.5V17.5M12.7 2.5V17.5M2.5 7.3H17.5M2.5 12.7H17.5" stroke="#111" stroke-width="1.6"/></svg>',
    'Съёмки': '<svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M2.5 7.2C2.5 6.1 3.4 5.2 4.5 5.2H6.2L7.6 3.2H12.4L13.8 5.2H15.5C16.6 5.2 17.5 6.1 17.5 7.2V15C17.5 16.1 16.6 17 15.5 17H4.5C3.4 17 2.5 16.1 2.5 15V7.2Z" stroke="#111" stroke-width="1.6" stroke-linejoin="round"/><circle cx="10" cy="10.8" r="3.1" stroke="#111" stroke-width="1.6"/></svg>',
    'Reels': '<svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg"><rect x="2" y="2" width="16" height="16" rx="4" stroke="#111" stroke-width="1.6"/><path d="M2.5 6.6H17.5M6.4 2.4L8.6 6.6M11.4 2.4L13.6 6.6" stroke="#111" stroke-width="1.6"/><path d="M8.4 9.3V14.3L12.6 11.8L8.4 9.3Z" fill="#111"/></svg>',
    'Дизайн': '<svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="10" cy="10" r="7.6" stroke="#111" stroke-width="1.6" stroke-dasharray="4.2 2.2"/><circle cx="10" cy="10" r="3.6" fill="#111"/></svg>',
  };
  const PLAY = '<svg width="14" height="16" viewBox="0 0 14 16" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M1 1.6V14.4C1 15.2 1.9 15.7 2.6 15.2L12.6 8.8C13.2 8.4 13.2 7.6 12.6 7.2L2.6 0.8C1.9 0.3 1 0.8 1 1.6Z" fill="#fff"/></svg>';
  async function hash(id) { const n = await figma.getNodeByIdAsync(id); return n.fills.find(f => f.type === 'IMAGE').imageHash; }
  function rect(name, w, h, hsh, r) { const x = figma.createRectangle(); x.name = name; x.resize(w, h); x.fills = PL.IMG(hsh); if (r) x.cornerRadius = r; return x; }
  async function icon(kind, m) {
    const b = PL.F('Icon / Format', 'HORIZONTAL', 0); b.primaryAxisAlignItems = 'CENTER'; b.counterAxisAlignItems = 'CENTER';
    b.primaryAxisSizingMode = 'FIXED'; b.counterAxisSizingMode = 'FIXED'; const s = m ? 34 : 38; b.resize(s, s); b.fills = PL.paint('accent/sage'); PL.rad(b, 'radius/pill');
    const v = figma.createNodeFromSvg(ICON[kind]); v.name = 'Glyph'; b.appendChild(v); return b;
  }
  async function media(kind, W, H) {
    const md = figma.createFrame(); md.name = 'Media / ' + kind; md.resize(W, H); md.fills = []; md.clipsContent = true; md.cornerRadius = 18;
    if (kind === 'Визуал') { // feed grid 3×2
      const g = 2, cw = (W - 2 * g) / 3, ch = (H - g) / 2; const hs = await Promise.all(SRC.vis.map(hash));
      hs.forEach((h, i) => { const r = rect('Post ' + (i + 1), cw, ch, h); md.appendChild(r); r.x = (i % 3) * (cw + g); r.y = Math.floor(i / 3) * (ch + g); });
    } else if (kind === 'Съёмки') { // photo carousel 4:5 with dots
      const pw = Math.round(H * 0.8), g = 6; const hs = await Promise.all(SRC.shoot.map(hash));
      hs.forEach((h, i) => { const r = rect('Photo ' + (i + 1), pw, H, h, 14); md.appendChild(r); r.x = i * (pw + g); r.y = 0; });
      const dots = PL.F('Dots', 'HORIZONTAL', 5, [5, 8, 5, 8]); dots.counterAxisAlignItems = 'CENTER'; dots.fills = PL.paint('bg/overlay'); PL.rad(dots, 'radius/pill');
      for (let i = 0; i < 5; i++) { const d = figma.createEllipse(); d.name = 'Dot'; d.resize(6, 6); d.fills = PL.paint('text/on-dark'); d.opacity = i === 0 ? 1 : 0.45; dots.appendChild(d); }
      md.appendChild(dots); dots.x = Math.round(pw / 2 - dots.width / 2); dots.y = H - dots.height - 10;
    } else if (kind === 'Reels') { // vertical videos 9:16
      const vw = Math.round(H * 9 / 16), g = 6; const hs = await Promise.all(SRC.reels.map(hash));
      hs.forEach((h, i) => { const r = rect('Reel ' + (i + 1), vw, H, h, 14); md.appendChild(r); r.x = i * (vw + g); r.y = 0; });
      const p = PL.F('Play', 'HORIZONTAL', 0); p.primaryAxisSizingMode = 'FIXED'; p.counterAxisSizingMode = 'FIXED'; p.resize(40, 40); p.primaryAxisAlignItems = 'CENTER'; p.counterAxisAlignItems = 'CENTER';
      p.fills = PL.paint('bg/surface-glass'); p.strokes = PL.paint('border/glass'); p.strokeWeight = 1; PL.rad(p, 'radius/pill'); const es = PL.ES('Liquid Glass/Button'); if (es) await p.setEffectStyleIdAsync(es.id);
      const g2 = figma.createNodeFromSvg(PLAY); g2.name = 'Glyph'; p.appendChild(g2); p.paddingLeft = 3; md.appendChild(p); p.x = Math.round(vw / 2 - 20); p.y = Math.round(H / 2 - 20);
    } else { // Дизайн: stories rings + posts
      const col = PL.F('Stack', 'VERTICAL', 10); md.appendChild(col); col.x = 0; col.y = 0;
      const rr = PL.F('Stories', 'HORIZONTAL', 0); rr.primaryAxisSizingMode = 'FIXED'; rr.resize(W, 10); rr.primaryAxisAlignItems = 'SPACE_BETWEEN'; rr.paddingLeft = rr.paddingRight = 4; col.appendChild(rr);
      const rs = Math.round((H - 10) * 0.33); const hs = await Promise.all(SRC.rings.map(hash));
      for (const h of hs) { const ring = figma.createFrame(); ring.name = 'Ring'; ring.resize(rs, rs); ring.fills = []; ring.strokes = PL.paint('accent/sage-strong'); ring.strokeWeight = 2; ring.strokeAlign = 'INSIDE'; PL.rad(ring, 'radius/pill');
        const c = figma.createEllipse(); c.name = 'Cover'; c.resize(rs - 8, rs - 8); c.fills = PL.IMG(h); ring.appendChild(c); c.x = 4; c.y = 4; rr.appendChild(ring); }
      const pr = PL.F('Posts', 'HORIZONTAL', 4); col.appendChild(pr); const ph = H - 10 - rs, pw = (W - 8) / 3; const ps = await Promise.all(SRC.posts.map(hash));
      ps.forEach((h, i) => { const r = rect('Post ' + (i + 1), pw, ph, h, 10); pr.appendChild(r); });
    }
    return md;
  }
  async function card(kind, m) {
    const W = m ? 280 : 292, P = 12, H = m ? 176 : 184;
    const c = figma.createComponent(); c.name = 'Practice=' + kind + ', Size=' + (m ? 'Mobile' : 'Desktop');
    c.layoutMode = 'VERTICAL'; c.itemSpacing = 12; c.paddingTop = c.paddingBottom = c.paddingLeft = c.paddingRight = P; c.primaryAxisSizingMode = 'AUTO'; c.counterAxisSizingMode = 'FIXED'; c.resize(W, 100);
    c.fills = PL.paint('bg/surface'); c.strokes = PL.paint('border/glass-soft'); c.strokeWeight = 1; c.strokeAlign = 'INSIDE'; PL.rad(c, 'radius/card'); c.clipsContent = true;
    const hd = PL.F('Header', 'HORIZONTAL', 10, [2, 2, 0, 2]); hd.counterAxisAlignItems = 'CENTER'; c.appendChild(hd); hd.layoutSizingHorizontal = 'FILL';
    hd.appendChild(await icon(kind, m));
    const tt = PL.F('Title', 'VERTICAL', 0); hd.appendChild(tt); tt.layoutSizingHorizontal = 'FILL';
    tt.appendChild(await PL.T(kind === 'Съёмки' ? 'Съемки' : kind, m ? 'Mobile/Body/L Bold' : 'Body/L Bold', 'text/primary', 'Name'));
    if (kind === 'Дизайн') tt.appendChild(await PL.T('Stories, Постов', m ? 'Mobile/Body/S Italic' : 'Body/S Italic', 'text/muted', 'Formats'));
    const btn = (await figma.getNodeByIdAsync(m ? '2074:12120' : '2021:963')).findOne(n => n.name.startsWith('Button / Glass')).clone();
    btn.name = 'Button / Glass / Посмотреть'; hd.appendChild(btn); PL.rad(btn, 'radius/pill'); btn.paddingLeft = btn.paddingRight = m ? 14 : 12; btn.paddingTop = btn.paddingBottom = m ? 11 : 5;
    const md = await media(kind, W - 2 * P, H); c.appendChild(md); md.layoutSizingHorizontal = 'FILL';
    return c;
  }
  return { SRC, card, media, icon };
})();
