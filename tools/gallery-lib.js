// Prototype-safe galleries: component sets with one variant per slide/position, arrows CHANGE_TO. pluginData 'GLIB'.
globalThis.GL = (() => {
  const SMART = { type: 'SMART_ANIMATE', easing: { type: 'EASE_OUT' }, duration: 0.35 };
  const IMG = h => [{ type: 'IMAGE', scaleMode: 'FILL', imageHash: h }];
  function F(name, dir, gap) { const f = figma.createFrame(); f.name = name; f.fills = []; f.clipsContent = false; if (dir) { f.layoutMode = dir; f.itemSpacing = gap || 0; f.primaryAxisSizingMode = 'AUTO'; f.counterAxisSizingMode = 'AUTO'; } return f; }
  async function link(node, dest) { await node.setReactionsAsync([{ trigger: { type: 'ON_CLICK' }, actions: [{ type: 'NODE', destinationId: dest.id, navigation: 'CHANGE_TO', transition: SMART }] }]); }
  async function wire(variants, getPrev, getNext) {
    for (let i = 0; i < variants.length; i++) {
      const v = variants[i];
      for (const n of getPrev(v)) if (i > 0) await link(n, variants[i - 1]); else if (n.name === 'Prev') n.opacity = 0.4;
      for (const n of getNext(v)) if (i < variants.length - 1) await link(n, variants[i + 1]); else if (n.name === 'Next') n.opacity = 0.4;
    }
  }
  function place(set, host, x, y) { host.appendChild(set); set.x = x; set.y = y; set.layoutMode = 'HORIZONTAL'; set.itemSpacing = 40; set.paddingLeft = set.paddingRight = set.paddingTop = set.paddingBottom = 40; set.primaryAxisSizingMode = 'AUTO'; set.counterAxisSizingMode = 'AUTO'; set.fills = []; }
  // single-slide viewer with dots + arrows (Визуал)
  async function viewer(o) { // o: {name, hashes, w, h, P (lib), dots:{2:[ids],3:[ids]}, arL, arR, host, x, y, mobile}
    const n = o.hashes.length, vs = [];
    for (let i = 0; i < n; i++) {
      const c = figma.createComponent(); c.name = 'Slide=' + (i + 1); c.fills = []; c.layoutMode = 'VERTICAL'; c.itemSpacing = 16; c.counterAxisAlignItems = 'CENTER'; c.primaryAxisSizingMode = 'AUTO'; c.counterAxisSizingMode = 'AUTO';
      const vp = figma.createFrame(); vp.name = 'Viewport'; vp.resize(o.w, o.h); vp.clipsContent = true; vp.fills = IMG(o.hashes[i]); o.P.rad(vp, 'radius/media'); c.appendChild(vp);
      const ctr = F('Controls', 'HORIZONTAL', 16); ctr.counterAxisAlignItems = 'CENTER'; c.appendChild(ctr);
      const l = o.arL.createInstance(), r = o.arR.createInstance(); l.name = 'Prev'; r.name = 'Next';
      const d = (await figma.getNodeByIdAsync(o.dots[Math.min(3, n)][i])).createInstance(); d.name = 'Pagination / Dots';
      ctr.appendChild(l); ctr.appendChild(d); ctr.appendChild(r); vs.push(c);
    }
    const set = figma.combineAsVariants(vs, o.host); set.name = o.name; place(set, o.host, o.x, o.y);
    await wire(vs, v => [v.findOne(n => n.name === 'Prev')], v => [v.findOne(n => n.name === 'Next'), v.findOne(n => n.name === 'Viewport')]);
    return set;
  }
  // horizontal strip with track offset per position (Съемки)
  async function strip(o) { // o: {name, slides:[[hash,w,h]], W, gap, P, arL, arR, host, x, y}
    const xs = []; let acc = 0; o.slides.forEach(s => { xs.push(acc); acc += s[1] + o.gap; }); const trackW = acc - o.gap; const maxOff = Math.max(0, trackW - o.W);
    const offs = []; for (const x of xs) { const v = Math.min(x, maxOff); if (!offs.length || v > offs[offs.length - 1]) offs.push(v); if (v >= maxOff) break; }
    const H = Math.max(...o.slides.map(s => s[2])); const vs = [];
    for (let i = 0; i < offs.length; i++) {
      const c = figma.createComponent(); c.name = 'Position=' + (i + 1); c.fills = []; c.layoutMode = 'VERTICAL'; c.itemSpacing = 16; c.counterAxisAlignItems = 'CENTER'; c.primaryAxisSizingMode = 'AUTO'; c.counterAxisSizingMode = 'AUTO';
      const vp = figma.createFrame(); vp.name = 'Viewport'; vp.resize(o.W, H); vp.clipsContent = true; vp.fills = []; c.appendChild(vp);
      const tr = F('Track', 'HORIZONTAL', o.gap); vp.appendChild(tr); tr.x = -offs[i]; tr.y = 0;
      o.slides.forEach((s, k) => { const r = figma.createRectangle(); r.name = 'Photo ' + (k + 1); r.resize(s[1], s[2]); r.fills = IMG(s[0]); o.P.rad(r, 'radius/media'); tr.appendChild(r); });
      const ctr = F('Controls', 'HORIZONTAL', 16); c.appendChild(ctr);
      const l = o.arL.createInstance(), r = o.arR.createInstance(); l.name = 'Prev'; r.name = 'Next'; ctr.appendChild(l); ctr.appendChild(r); vs.push(c);
    }
    const set = figma.combineAsVariants(vs, o.host); set.name = o.name; place(set, o.host, o.x, o.y);
    await wire(vs, v => [v.findOne(n => n.name === 'Prev')], v => [v.findOne(n => n.name === 'Next')]);
    return set;
  }
  // instagram story viewer: one story per variant, progress segments, header, arrows (desktop) / tap zones
  async function story(o) { // o: {name,title,hashes,W,H,P,arL,arR,host,x,y,mobile}
    const n = o.hashes.length, vs = [], P = o.P;
    for (let i = 0; i < n; i++) {
      const c = figma.createComponent(); c.name = 'Story=' + (i + 1); c.fills = []; c.layoutMode = 'HORIZONTAL'; c.itemSpacing = 24; c.counterAxisAlignItems = 'CENTER'; c.primaryAxisSizingMode = 'AUTO'; c.counterAxisSizingMode = 'AUTO';
      let l, r; if (!o.mobile) { l = o.arL.createInstance(); l.name = 'Prev'; c.appendChild(l); }
      const st = figma.createFrame(); st.name = 'Story'; st.resize(o.W, o.H); st.clipsContent = true; st.fills = IMG(o.hashes[i]); P.rad(st, 'radius/step'); c.appendChild(st);
      if (!o.mobile) { r = o.arR.createInstance(); r.name = 'Next'; c.appendChild(r); }
      const top = F('Top', 'VERTICAL', o.mobile ? 10 : 12); top.paddingLeft = top.paddingRight = top.paddingTop = top.paddingBottom = o.mobile ? 12 : 16; st.appendChild(top); top.counterAxisSizingMode = 'FIXED'; top.resize(o.W, 10); top.primaryAxisSizingMode = 'AUTO'; top.x = 0; top.y = 0;
      top.fills = [{ type: 'GRADIENT_LINEAR', gradientTransform: [[0, 1, 0], [-1, 0, 1]], gradientStops: [{ position: 0, color: { r: 0, g: 0, b: 0, a: 0.35 } }, { position: 1, color: { r: 0, g: 0, b: 0, a: 0 } }] }];
      const bar = F('Progress', 'HORIZONTAL', o.mobile ? 3 : 4); top.appendChild(bar); bar.layoutSizingHorizontal = 'FILL';
      for (let k = 0; k < n; k++) { const s = figma.createRectangle(); s.name = 'Segment ' + (k + 1); s.resize(10, 2); s.cornerRadius = 1; s.fills = P.paint(k <= i ? 'text/on-dark' : 'bg/story-track'); bar.appendChild(s); s.layoutGrow = 1; }
      const hd = F('Header', 'HORIZONTAL', o.mobile ? 8 : 10); hd.counterAxisAlignItems = 'CENTER'; top.appendChild(hd);
      const av = figma.createEllipse(); av.name = 'Avatar'; av.resize(o.mobile ? 28 : 32, o.mobile ? 28 : 32); av.fills = IMG(o.hashes[0]); av.strokes = P.paint('text/on-dark'); av.strokeWeight = 1; hd.appendChild(av);
      hd.appendChild(await P.T(o.title, o.mobile ? 'Mobile/Body/S Medium' : 'Body/S Medium', 'text/on-dark', 'Title'));
      const tl = figma.createRectangle(); tl.name = 'Tap / Prev'; tl.fills = []; st.appendChild(tl); tl.resize(Math.round(o.W / 3), o.H - 100); tl.x = 0; tl.y = 80;
      const tr = figma.createRectangle(); tr.name = 'Tap / Next'; tr.fills = []; st.appendChild(tr); tr.resize(o.W - Math.round(o.W / 3), o.H - 100); tr.x = Math.round(o.W / 3); tr.y = 80;
      vs.push(c);
    }
    const set = figma.combineAsVariants(vs, o.host); set.name = o.name; place(set, o.host, o.x, o.y);
    await wire(vs, v => [v.findOne(n => n.name === 'Prev'), v.findOne(n => n.name === 'Tap / Prev')].filter(Boolean), v => [v.findOne(n => n.name === 'Next'), v.findOne(n => n.name === 'Tap / Next')].filter(Boolean));
    return set;
  }
  return { viewer, strip, story };
})();
