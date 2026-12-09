// Mobile 390 helpers. Stored in figma.root pluginData 'M4src', loaded via eval.
globalThis.M4 = (() => {
  // raw font sizes (texts without a style) -> [size, lineHeight]
  function scaleRaw(fs) {
    if (fs >= 34) return [28, 34];
    if (fs >= 28) return [24, 28];
    if (fs >= 24) return [20, 26];
    if (fs >= 20) return [17, 24];
    if (fs >= 18.5) return [16, 24];
    if (fs >= 17) return [15, 20];
    return null;
  }
  async function styleMap() {
    const ts = await figma.getLocalTextStylesAsync();
    const byName = {}; ts.forEach(t => byName[t.name] = t);
    const map = {};
    ts.forEach(t => { if (!t.name.startsWith('Mobile/') && byName['Mobile/' + t.name]) map[t.id] = byName['Mobile/' + t.name].id; });
    // ids of mobile styles (already mapped)
    const mobile = new Set(ts.filter(t => t.name.startsWith('Mobile/')).map(t => t.id));
    return { map, mobile };
  }
  async function loadFonts(t) {
    const fonts = t.getRangeAllFontNames(0, t.characters.length);
    for (const f of fonts) await figma.loadFontAsync(f);
  }
  // Remap every text under root to Mobile styles, segment by segment.
  async function mobText(root, sm) {
    sm = sm || await styleMap();
    const texts = root.type === 'TEXT' ? [root] : root.findAll(n => n.type === 'TEXT');
    let n = 0, raw = 0;
    // texts inside nested instances belong to their own components — skip
    const inInst = (n) => { let p = n.parent; while (p && p !== root) { if (p.type === 'INSTANCE') return true; p = p.parent; } return false; };
    for (const t of texts) {
      if (!t.characters.length || inInst(t)) continue;
      if (t.getPluginData('m4') === '1') continue;
      await loadFonts(t);
      const segs = t.getStyledTextSegments(['textStyleId', 'fontSize', 'lineHeight', 'fills']);
      for (const s of segs) {
        if (s.textStyleId && sm.map[s.textStyleId]) {
          await t.setRangeTextStyleIdAsync(s.start, s.end, sm.map[s.textStyleId]);
          // keep bound fills of the range
          t.setRangeFills(s.start, s.end, s.fills);
          n++;
        } else if (!s.textStyleId || !sm.mobile.has(s.textStyleId)) {
          const r = scaleRaw(s.fontSize);
          if (r) {
            t.setRangeFontSize(s.start, s.end, r[0]);
            if (s.lineHeight.unit === 'PIXELS') t.setRangeLineHeight(s.start, s.end, { unit: 'PIXELS', value: Math.round(s.lineHeight.value * r[0] / s.fontSize) });
            raw++;
          }
        }
      }
      t.setPluginData('m4', '1');
    }
    return { styled: n, raw };
  }
  // text width behaviour: fixed/auto texts wider than avail -> fill width, auto height
  function fitText(t) {
    if (t.parent && t.parent.layoutMode && t.parent.layoutMode !== 'NONE' && t.layoutPositioning !== 'ABSOLUTE') {
      if (t.textAutoResize === 'WIDTH_AND_HEIGHT' || t.textAutoResize === 'NONE' || t.textAutoResize === 'TRUNCATE') t.textAutoResize = 'HEIGHT';
      t.layoutSizingHorizontal = 'FILL';
    } else {
      if (t.textAutoResize !== 'WIDTH_AND_HEIGHT') t.textAutoResize = 'HEIGHT';
    }
  }
  const sp = v => v <= 12 ? v : v <= 24 ? Math.round(v * 0.75) : v <= 48 ? Math.round(v * 0.6) : Math.min(40, Math.round(v * 0.5));
  function scaleSpacing(f) {
    if (!f.layoutMode || f.layoutMode === 'NONE') return;
    if (f.itemSpacing > 0) f.itemSpacing = sp(f.itemSpacing);
    for (const k of ['paddingTop', 'paddingBottom', 'paddingLeft', 'paddingRight']) if (f[k] > 0) f[k] = sp(f[k]);
  }
  // keep image aspect after width change
  function keepRatio(n, w) {
    const r = n.height / n.width; n.resize(w, Math.round(w * r));
  }
  // ---- generic adaptation of an auto-layout subtree to width W ----
  const isImg = n => n.fills && n.fills !== figma.mixed && n.fills.some(f => f.type === 'IMAGE');
  function inAL(n) { return n.parent && n.parent.layoutMode && n.parent.layoutMode !== 'NONE' && n.layoutPositioning !== 'ABSOLUTE'; }
  function adapt(n, W, depth, log) {
    log = log || [];
    if (n.getPluginData && n.getPluginData('m4skip') === '1') return log;
    if (n.type === 'TEXT') {
      if (inAL(n)) {
        if (n.textAutoResize !== 'WIDTH_AND_HEIGHT' || n.width > W) { fitText(n); }
      } else if (n.width > W) { n.textAutoResize = 'HEIGHT'; n.resize(W, n.height); }
      return log;
    }
    if (n.type === 'INSTANCE') {
      if (n.width > W && inAL(n)) n.layoutSizingHorizontal = 'FILL';
      return log;
    }
    if (n.type === 'RECTANGLE' || n.type === 'ELLIPSE' || n.type === 'VECTOR') {
      if (n.width > W) {
        const r = n.height / n.width;
        if (inAL(n)) { n.layoutSizingHorizontal = 'FILL'; n.layoutSizingVertical = 'FIXED'; n.resize(W, Math.round(W * r)); }
        else n.resize(W, Math.round(W * r));
      }
      return log;
    }
    if (!('children' in n)) return log;
    const al = n.layoutMode && n.layoutMode !== 'NONE';
    if (!al) {
      // free composition: compress x positions to fit W
      if (n.width > W + 0.5) {
        const Wold = n.width;
        for (const c of n.children) {
          if (c.width >= W) { if (c.type === 'TEXT') { c.textAutoResize = 'HEIGHT'; c.resize(W, c.height); } else if (isImg(c) || c.type === 'RECTANGLE') { const r = c.height / c.width; c.resize(W, Math.round(W * r)); } c.x = 0; }
          else c.x = Math.round(c.x * (W - c.width) / Math.max(1, (Wold - c.width)));
        }
        if (inAL(n)) { n.layoutSizingHorizontal = 'FIXED'; }
        n.resize(W, n.height);
        log.push('NONE squeezed ' + n.name + ' ' + Math.round(Wold) + '→' + W);
      }
      for (const c of n.children) if ('children' in c && c.type !== 'INSTANCE') adapt(c, c.width, depth + 1, log);
      return log;
    }
    // AL frame
    n.strokesIncludedInLayout = false;
    if (depth === 0) { n.paddingLeft = 16; n.paddingRight = 16; }
    else {
      if (/^Wrap/.test(n.name)) { n.paddingLeft = 0; n.paddingRight = 0; }
      else { n.paddingLeft = sp(n.paddingLeft); n.paddingRight = sp(n.paddingRight); }
    }
    n.paddingTop = sp(n.paddingTop); n.paddingBottom = sp(n.paddingBottom);
    if (n.itemSpacing > 0) n.itemSpacing = sp(n.itemSpacing);
    if (depth > 0 && inAL(n) && n.layoutSizingHorizontal === 'FIXED' && n.width > W) n.layoutSizingHorizontal = 'FILL';
    if (n.layoutSizingVertical === 'FIXED' && n.type !== 'COMPONENT') { try { n.layoutSizingVertical = 'HUG'; } catch (e) { } }
    const inner = Math.min(W, n.width) - n.paddingLeft - n.paddingRight;
    const flow = n.children.filter(c => c.layoutPositioning !== 'ABSOLUTE' && c.visible);
    if (n.layoutMode === 'HORIZONTAL') {
      const total = flow.reduce((s, c) => s + c.width, 0) + n.itemSpacing * Math.max(0, flow.length - 1);
      if (total > inner + 0.5) {
        const small = flow.every(c => c.height <= 64);
        if (small) { n.layoutWrap = 'WRAP'; n.counterAxisSpacing = Math.max(8, n.itemSpacing); if (inAL(n)) n.layoutSizingHorizontal = 'FILL'; log.push('wrap ' + n.name); }
        else {
          n.layoutMode = 'VERTICAL';
          if (n.primaryAxisAlignItems === 'SPACE_BETWEEN') n.primaryAxisAlignItems = 'MIN';
          for (const c of flow) { try { c.layoutSizingHorizontal = 'FILL'; if (c.layoutSizingVertical === 'FILL') c.layoutSizingVertical = 'HUG'; } catch (e) { } }
          if (inAL(n)) { try { n.layoutSizingHorizontal = 'FILL'; } catch (e) { } }
          log.push('vertical ' + n.name);
        }
      }
    }
    // buttons: touch target >= 44 px
    if (/^Button/.test(n.name) && n.height < 44) { const add = Math.ceil((44 - n.height) / 2); n.paddingTop += add; n.paddingBottom += add; }
    for (const c of n.children) adapt(c, inner, depth + 1, log);
    // absolute children: keep inside
    for (const c of n.children) if (c.layoutPositioning === 'ABSOLUTE' && c.x + c.width > n.width) c.x = Math.max(0, n.width - c.width);
    // a hugging container whose child fills must fill too, otherwise it collapses
    if (depth > 0 && inAL(n) && n.layoutSizingHorizontal === 'HUG' && n.children.some(c => c.layoutSizingHorizontal === 'FILL')) { try { n.layoutSizingHorizontal = 'FILL'; } catch (e) { } }
    return log;
  }
  // remove hard line breaks (\n, U+2028) set for desktop width; trailingOnly — only at the end
  async function unbreak(t, trailingOnly) {
    const fonts = t.getRangeAllFontNames(0, t.characters.length); for (const f of fonts) await figma.loadFontAsync(f);
    const isBr = ch => ch === '\n' || ch === '\u2028';
    let c = 0;
    while (t.characters.length && isBr(t.characters[t.characters.length - 1])) { t.deleteCharacters(t.characters.length - 1, t.characters.length); c++; }
    if (trailingOnly) return c;
    for (let i = t.characters.length - 1; i >= 0; i--) {
      if (!isBr(t.characters[i])) continue;
      const prev = t.characters[i - 1], next = t.characters[i + 1];
      if (prev === ' ' || next === ' ' || next === undefined) t.deleteCharacters(i, i + 1);
      else { t.insertCharacters(i + 1, ' ', 'BEFORE'); t.deleteCharacters(i, i + 1); }
      c++;
    }
    t.setPluginData('unbreak', String(c));
    return c;
  }
  // «Ключевые кейсы»: 2 desktop rows (headers / cards) -> horizontal scroll of columns (header + card)
  async function casesCarousel(s) {
    await mobText(s);
    const title = s.children.find(c => c.type === 'TEXT');
    const rows = s.children.filter(c => c.name === 'Row');
    const heads = [...rows[0].children], cards = [...rows[1].children];
    s.paddingLeft = 0; s.paddingRight = 0; s.paddingTop = 24; s.paddingBottom = 40; s.itemSpacing = 16; s.layoutSizingVertical = 'HUG';
    const mk = (name, dir) => { const f = figma.createFrame(); f.name = name; f.fills = []; f.clipsContent = false; f.layoutMode = dir; f.primaryAxisSizingMode = 'AUTO'; f.counterAxisSizingMode = 'AUTO'; return f; };
    const hw = mk('Heading', 'VERTICAL'); hw.paddingLeft = hw.paddingRight = 16; s.insertChild(s.children.indexOf(title), hw); hw.layoutSizingHorizontal = 'FILL'; hw.appendChild(title); fitText(title);
    const car = mk('Carousel / Cases', 'VERTICAL'); car.clipsContent = true; s.insertChild(s.children.indexOf(hw) + 1, car); car.layoutSizingHorizontal = 'FILL'; car.overflowDirection = 'HORIZONTAL';
    const track = mk('Track', 'HORIZONTAL'); track.itemSpacing = 12; track.paddingLeft = track.paddingRight = 16; car.appendChild(track);
    const texts = [];
    for (let i = 0; i < heads.length; i++) {
      const h = heads[i], c = cards[i];
      const col = mk('Case / ' + h.name.split('/').pop().trim(), 'VERTICAL'); col.itemSpacing = 10; track.appendChild(col);
      col.appendChild(h); h.layoutSizingHorizontal = 'FIXED'; h.resize(300, h.height); h.layoutSizingVertical = 'HUG'; h.primaryAxisAlignItems = 'SPACE_BETWEEN'; h.itemSpacing = 8; h.paddingLeft = 16; h.paddingRight = 16;
      for (const w of h.findAll(n => n.name === 'Wrap')) w.paddingTop = 0;
      h.counterAxisAlignItems = 'CENTER';
      col.appendChild(c);
      const tc = c.findOne(n => n.name.startsWith('Card / Case Text')), ph = c.findOne(n => n.type === 'RECTANGLE');
      tc.paddingTop = 20; tc.paddingBottom = 20; tc.paddingLeft = 18; tc.paddingRight = 18; tc.layoutSizingVertical = 'HUG';
      tc.resize(260, tc.height); tc.x = 40; tc.y = Math.min(tc.y, 132);
      const t = tc.findOne(n => n.type === 'TEXT'); t.textAutoResize = 'HEIGHT'; t.layoutSizingHorizontal = 'FILL';
      texts.push(tc);
    }
    // equal heights
    const maxH = Math.max(...texts.map(t => t.height));
    for (const tc of texts) { tc.layoutSizingVertical = 'FIXED'; tc.resize(tc.width, maxH); const c = tc.parent; c.resize(300, tc.y + maxH); }
    for (const r of rows) if (!r.children.length) r.remove();
    return { h: s.height, track: track.width, maxH };
  }
  // Photo Frame (NONE + one image rect) keeps its crop when the frame is resized
  function cropSave(root) {
    const fr = root.findAll(n => n.type === 'FRAME' && n.layoutMode === 'NONE' && /^Photo Frame/.test(n.name) && n.children.length === 1 && isImg(n.children[0]));
    for (const f of fr) { const p = f.children[0]; f.setPluginData('crop', JSON.stringify({ fw: f.width, fh: f.height, px: p.x, py: p.y, pw: p.width, ph: p.height })); }
    return fr.length;
  }
  function cropRestore(root, maxH) {
    const fr = root.findAll(n => n.getPluginData && n.getPluginData('crop'));
    for (const f of fr) {
      const c = JSON.parse(f.getPluginData('crop')); const p = f.children[0]; const k = f.width / c.fw;
      let h = Math.round(c.fh * k), dy = 0;
      if (maxH && h > maxH) { dy = Math.round((h - maxH) / 2); h = maxH; }
      if (f.parent.layoutMode && f.parent.layoutMode !== 'NONE') f.layoutSizingVertical = 'FIXED';
      f.resize(f.width, h); p.resize(Math.round(c.pw * k), Math.round(c.ph * k)); p.x = Math.round(c.px * k); p.y = Math.round(c.py * k) - dy;
      f.setPluginData('crop', '');
    }
    return fr.length;
  }
  // badges wider than their container fill it and wrap the label
  function fixBadges(root) {
    let n = 0;
    for (const b of root.findAll(x => x.type === 'FRAME' && /^Badge/.test(x.name) && x.layoutMode && x.layoutMode !== 'NONE')) {
      const p = b.parent; if (!p || !p.layoutMode || p.layoutMode === 'NONE') continue;
      const avail = p.width - p.paddingLeft - p.paddingRight;
      if (b.width > avail + 0.5) { b.layoutSizingHorizontal = 'FILL'; for (const t of b.findAll(x => x.type === 'TEXT')) { t.textAutoResize = 'HEIGHT'; t.layoutSizingHorizontal = 'FILL'; } n++; }
    }
    return n;
  }
  // wrap a wide node (screenshot grid, table, collage) into a horizontal scroll container, scaled by k
  function scrollWrap(node, name, k) {
    const p = node.parent, idx = p.children.indexOf(node);
    const car = figma.createFrame(); car.name = 'Carousel / ' + name; car.fills = []; car.clipsContent = true;
    car.layoutMode = 'VERTICAL'; car.primaryAxisSizingMode = 'AUTO'; car.counterAxisSizingMode = 'FIXED'; car.overflowDirection = 'HORIZONTAL';
    p.insertChild(idx, car);
    if (p.layoutMode && p.layoutMode !== 'NONE') car.layoutSizingHorizontal = 'FILL';
    car.appendChild(node);
    if (node.layoutSizingHorizontal) { node.layoutSizingHorizontal = 'FIXED'; node.layoutSizingVertical = 'FIXED'; }
    if (k && k !== 1) node.rescale(k);
    node.setPluginData('m4skip', '1');
    return car;
  }
  return { scrollWrap, fixBadges, cropSave, cropRestore, casesCarousel, unbreak, styleMap, mobText, fitText, scaleSpacing, sp, keepRatio, scaleRaw, adapt, isImg };
})();
