// Instagram-like post gallery sets + post modals. pluginData 'POSTLIB'
globalThis.PO = (() => {
  const SM = { type: 'SMART_ANIMATE', easing: { type: 'EASE_OUT' }, duration: 0.3 };
  async function gallery(o) { // o: {name,hashes,W,H,P,arL,arR,host,x,y,arrows}
    const P = o.P, n = o.hashes.length, vs = [];
    for (let i = 0; i < n; i++) {
      const c = figma.createComponent(); c.name = 'Slide=' + (i + 1); c.resize(o.W, o.H); c.clipsContent = true; c.fills = P.IMG(o.hashes[i]);
      if (o.arrows) { const l = o.arL.createInstance(), r = o.arR.createInstance(); l.name = 'Prev'; r.name = 'Next'; c.appendChild(l); c.appendChild(r); l.x = 16; r.x = o.W - 16 - 48; l.y = r.y = Math.round(o.H / 2 - 24); if (i === 0) l.visible = false; if (i === n - 1) r.visible = false; }
      const dots = P.F('Dots', 'HORIZONTAL', 4); c.appendChild(dots);
      for (let k = 0; k < n; k++) { const d = figma.createEllipse(); d.name = 'Dot ' + (k + 1); d.resize(6, 6); d.fills = P.paint(k === i ? 'text/on-dark' : 'bg/story-track'); dots.appendChild(d); }
      dots.x = Math.round((o.W - dots.width) / 2); dots.y = o.H - 24; vs.push(c);
    }
    const set = figma.combineAsVariants(vs, figma.currentPage); set.name = o.name; o.host.appendChild(set); set.x = o.x; set.y = o.y;
    set.layoutMode = 'HORIZONTAL'; set.itemSpacing = 40; set.paddingLeft = set.paddingRight = set.paddingTop = set.paddingBottom = 40; set.primaryAxisSizingMode = 'AUTO'; set.counterAxisSizingMode = 'AUTO'; set.fills = [];
    for (let i = 0; i < n; i++) {
      const v = vs[i]; const go = async (node, j) => node.setReactionsAsync([{ trigger: { type: 'ON_CLICK' }, actions: [{ type: 'NODE', destinationId: vs[j].id, navigation: 'CHANGE_TO', transition: SM }] }]);
      if (o.arrows) { if (i > 0) await go(v.findOne(x => x.name === 'Prev'), i - 1); if (i < n - 1) await go(v.findOne(x => x.name === 'Next'), i + 1); }
      else if (i < n - 1) await go(v, i + 1); else if (n > 1) await go(v, 0);
    }
    return set;
  }
  async function caption(P, handle, cap, date, mobile) {
    const t = figma.createText(); const s = handle + ' ' + cap; t.characters = s;
    await t.setRangeTextStyleIdAsync(0, s.length, P.TS(mobile ? 'Mobile/Body/S Regular' : 'Body/S Regular').id);
    await t.setRangeTextStyleIdAsync(0, handle.length, P.TS(mobile ? 'Mobile/Body/S Bold' : 'Body/S Bold').id);
    t.fills = P.paint('text/body'); t.name = 'Caption';
    const d = await P.T(date, mobile ? 'Mobile/Body/S Regular' : 'Body/S Regular', 'text/muted', 'Date');
    return [t, d];
  }
  function avatar(P, hash, size) { const a = figma.createEllipse(); a.name = 'Avatar'; a.resize(size, size); a.fills = P.IMG(hash); a.strokes = P.paint('bg/badge-neutral'); a.strokeWeight = 1; return a; }
  return { gallery, caption, avatar };
})();
