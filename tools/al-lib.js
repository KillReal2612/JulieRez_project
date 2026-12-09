// Auto Layout converter for figma-console (Step 3.3). Loaded into globalThis.AL3.
// Converts an absolutely-positioned frame into nested Auto Layout preserving exact positions.
globalThis.AL3 = (() => {
  const T = 2; // allowed overlap (px) for a row/column cut
  const isImg = n => n.type === 'RECTANGLE' && Array.isArray(n.fills) && n.fills.some(f => f.type === 'IMAGE');
  const isBadge = n => n.type === 'FRAME' && /^(Badge \/|Case Header|Card Header|Badge$)/.test(n.name);
  const hasEff = n => 'effects' in n && n.effects.some(e => e.visible);
  const bnd = items => { const x = Math.min(...items.map(i => i.x)), y = Math.min(...items.map(i => i.y)); return { x, y, w: Math.max(...items.map(i => i.x + i.w)) - x, h: Math.max(...items.map(i => i.y + i.h)) - y }; };
  const inside = (a, b, tol = 0.5) => a.x >= b.x - tol && a.y >= b.y - tol && a.x + a.w <= b.x + b.w + tol && a.y + a.h <= b.y + b.h + tol;
  const overlap = (a, b) => a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5;

  // frame that crops its content (photo frames) or overflows -> treat as leaf
  const isCrop = f => f.children.length === 0 || (f.children.length === 1 && isImg(f.children[0])) ||
    f.children.some(c => c.x < -0.5 || c.y < -0.5) ||
    f.children.some(c => Math.abs(c.rotation || 0) > 0.01);
  const canHost = (f, opts) => f.type === 'FRAME' && f.layoutMode === 'NONE' && !opts.abs.has(f.id) && !isBadge(f) && f.children.length >= 0 &&
    !(f.children.length === 1 && isImg(f.children[0])) && !(opts.noEmbedIntoEffects && hasEff(f));

  function mk(name, host) { const f = figma.createFrame(); f.name = name; f.fills = []; f.clipsContent = false; host.appendChild(f); return f; }

  function cut(items, ax) {
    const s = ax, d = ax === 'y' ? 'h' : 'w';
    const arr = [...items].sort((a, b) => a[s] - b[s]); const gs = []; let cur = [arr[0]], end = arr[0][s] + arr[0][d];
    for (let i = 1; i < arr.length; i++) { const it = arr[i]; if (it[s] >= end - T) { gs.push(cur); cur = [it]; end = it[s] + it[d]; } else { cur.push(it); end = Math.max(end, it[s] + it[d]); } }
    gs.push(cur); return gs;
  }
  function plan(items) {
    if (items.length === 1) return { t: 'L', it: items[0], b: items[0] };
    let g = cut(items, 'y'); if (g.length > 1) return { t: 'V', c: g.map(plan), b: bnd(items) };
    g = cut(items, 'x'); if (g.length > 1) return { t: 'H', c: g.map(plan), b: bnd(items) };
    return { t: 'O', items, b: bnd(items) };
  }
  function wrap(node, padMain, padCross, V, host, st) {
    const w = mk('Wrap', host); w.layoutMode = 'VERTICAL'; w.strokesIncludedInLayout = false; w.primaryAxisSizingMode = 'AUTO'; w.counterAxisSizingMode = 'AUTO';
    w.paddingTop = V ? padMain : padCross; w.paddingLeft = V ? padCross : padMain; w.appendChild(node); st.wraps++; return w;
  }
  function mat(p, host, st) {
    if (p.t === 'L') {
      const it = p.it;
      if (it.pair) { // badge + card block
        const f = mk('Block', host); f.layoutMode = 'VERTICAL'; f.primaryAxisSizingMode = 'AUTO'; f.counterAxisSizingMode = 'AUTO';
        const [B, C] = it.pair; const pb = { t: 'V', c: [{ t: 'L', it: B, b: B }, { t: 'L', it: C, b: C }], b: it };
        fillC(f, pb, host, st); f.itemReverseZIndex = B.z > C.z; f.name = 'Block / ' + B.n.name.replace(/^Badge \/ /, '');
        st.blocks++; return { node: f, created: true };
      }
      if (it.cluster) return mat({ t: 'O', items: it.cluster, b: it }, host, st);
      return { node: it.n, created: false };
    }
    if (p.t === 'O') {
      const f = mk('Overlay', host); f.resize(Math.max(1, p.b.w), Math.max(1, p.b.h));
      const flat = []; for (const it of p.items) { if (it.pair) flat.push(...it.pair); else flat.push(it); }
      flat.sort((a, b) => a.z - b.z); for (const it of flat) { f.appendChild(it.n); it.n.x = it.x - p.b.x; it.n.y = it.y - p.b.y; }
      st.overlays.push(flat.map(i => i.n.name).join(' + ').slice(0, 120)); return { node: f, created: true, overlay: true };
    }
    const V = p.t === 'V'; const f = mk(V ? 'Stack' : 'Row', host); f.layoutMode = V ? 'VERTICAL' : 'HORIZONTAL';
    f.primaryAxisSizingMode = 'AUTO'; f.counterAxisSizingMode = 'AUTO'; fillC(f, p, host, st); return { node: f, created: true };
  }
  function fillC(f, p, host, st) {
    const V = p.t === 'V'; const kids = p.c; const C = p.box || p.b;
    const main = V ? 'y' : 'x', mainD = V ? 'h' : 'w', cross = V ? 'x' : 'y';
    const gaps = []; for (let i = 1; i < kids.length; i++) gaps.push(kids[i].b[main] - (kids[i - 1].b[main] + kids[i - 1].b[mainD]));
    const sp = gaps.length ? Math.min(...gaps) : 0; const crossMin = Math.min(...kids.map(k => k.b[cross]));
    const nodes = kids.map((k, i) => {
      const m = mat(k, host, st); let node = m.node; const em = i > 0 ? gaps[i - 1] - sp : 0; const ec = k.b[cross] - crossMin;
      if (em > 0.01 || ec > 0.01) {
        if (m.created && !m.overlay) { if (V) { node.paddingTop += em; node.paddingLeft += ec; } else { node.paddingLeft += em; node.paddingTop += ec; } }
        else node = wrap(node, em, ec, V, host, st);
      }
      return node;
    });
    for (const n of nodes) f.appendChild(n);
    if (f.layoutMode === 'NONE') f.layoutMode = V ? 'VERTICAL' : 'HORIZONTAL'; f.strokesIncludedInLayout = false;
    f.itemSpacing = sp;
    if (V) { f.paddingTop = kids[0].b.y - C.y; f.paddingLeft = crossMin - C.x; } else { f.paddingLeft = kids[0].b.x - C.x; f.paddingTop = crossMin - C.y; }
    if (p.box) { const cb = p.b; f.paddingRight = Math.max(0, C.x + C.w - (cb.x + cb.w)); f.paddingBottom = Math.max(0, C.y + C.h - (cb.y + cb.h)); }
  }

  // convert one container (frame) whose children are absolute. Returns stats.
  function container(F, opts, st) {
    const kids = [...F.children];
    const abs = kids.filter(c => opts.abs.has(c.id) || Math.abs(c.rotation || 0) > 0.01 || c.layoutPositioning === 'ABSOLUTE');
    let items = kids.filter(c => !abs.includes(c)).map(n => ({ n, x: n.x, y: n.y, w: n.width, h: n.height, z: F.children.indexOf(n) }));
    if (items.length === 0) return;
    // badge + card pairs
    const used = new Set(); const pairs = [];
    for (const B of items.filter(i => isBadge(i.n))) {
      const C = items.find(c => c !== B && !used.has(c) && c.n.type === 'FRAME' && !isBadge(c.n) && c.y > B.y && c.y < B.y + B.h && Math.abs(c.x - B.x) <= 6 && B.w <= c.w + 0.5);
      if (C && !used.has(B)) { used.add(B); used.add(C); const b = bnd([B, C]); pairs.push({ ...b, z: Math.max(B.z, C.z), pair: [B, C] }); }
    }
    items = items.filter(i => !used.has(i)).concat(pairs);
    const box = { x: 0, y: 0, w: F.width, h: F.height };
    let p = plan(items);
    if (p.t === 'O') {
      const ov = (a, b) => a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5;
      const comp = items.map((_, i) => i); const find = i => comp[i] === i ? i : (comp[i] = find(comp[i]));
      for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) if (ov(items[i], items[j])) comp[find(i)] = find(j);
      const groups = {}; items.forEach((it, i) => (groups[find(i)] = groups[find(i)] || []).push(it));
      const gl = Object.values(groups);
      if (gl.length === 1) { st.combined.push(F.name + ': единая композиция с наложениями — оставлена absolute'); return; }
      items = gl.map(g => g.length === 1 ? g[0] : { ...bnd(g), z: Math.max(...g.map(i => i.z)), cluster: g });
      p = plan(items);
      if (p.t === 'O') {
        const rest = items.filter(i => !i.cluster), cl = items.filter(i => i.cluster);
        if (!rest.length || (rest.length > 1 && plan(rest).t === 'O')) { st.combined.push(F.name + ': без разрезов'); return; }
        const parts = [];
        const rp = plan(rest);
        if (rp.t === 'L' && !rp.it.pair) parts.push({ node: rp.it.n, b: rp.it, z: rp.it.z });
        else { const m = mat(rp, F, st); if (rp.t !== 'L') m.node.name = 'Content'; parts.push({ node: m.node, b: rp.b, z: Math.min(...rest.map(i => i.z)) }); }
        for (const c of cl) { const m = mat({ t: 'O', items: c.cluster, b: c }, F, st); m.node.name = 'Media'; parts.push({ node: m.node, b: c, z: c.z }); }
        for (const a of abs) parts.push({ node: a, b: { x: a.x, y: a.y }, z: kids.indexOf(a) });
        parts.sort((a, b) => a.z - b.z);
        for (const pt of parts) { F.appendChild(pt.node); pt.node.x = pt.b.x; pt.node.y = pt.b.y; }
        st.combined.push(F.name + ': контент на AL (Content) + медиа-композиция absolute (Media)'); return;
      }
    }
    const root = p.t === 'L' ? { t: 'V', c: [p], b: p.b, box } : { ...p, box };
    const w0 = F.width, h0 = F.height;
    const absPos = abs.map(a => [a, a.x, a.y]);
    // materialize children; then switch F to auto layout
    fillC(F, root, F, st);
    F.primaryAxisSizingMode = 'FIXED'; F.counterAxisSizingMode = 'FIXED'; F.resize(w0, h0);
    for (const [a, x, y] of absPos) { a.layoutPositioning = 'ABSOLUTE'; a.x = x; a.y = y; st.absolute.push(F.name + ' → ' + a.name); }
    if (F.layoutMode === 'VERTICAL' && F.counterAxisSizingMode === 'FIXED') for (const c of F.children) if (c.type === 'TEXT' && c.textAutoResize !== 'WIDTH_AND_HEIGHT' && c.layoutPositioning !== 'ABSOLUTE' && Math.abs(c.width - (F.width - F.paddingLeft - F.paddingRight)) < 0.01) { c.layoutSizingHorizontal = 'FILL'; st.fill++; }
    // keep absolute items at their original z: originally above overlapped flow items? put on top
    const zmap = new Map(kids.map((k, i) => [k.id, i])); const ovs = F.children.filter(c => c.name === 'Overlay' && c.layoutPositioning !== 'ABSOLUTE');
    for (const a of abs) { const ov = ovs.find(o => a.x < o.x + o.width && o.x < a.x + a.width && a.y < o.y + o.height && o.y < a.y + a.height); if (ov) { const ax = a.x - ov.x, ay = a.y - ov.y, az = zmap.get(a.id); let idx = 0; for (const c of ov.children) if ((zmap.has(c.id) ? zmap.get(c.id) : -1) < az) idx++; ov.insertChild(idx, a); a.x = ax; a.y = ay; st.absolute.push('  ↳ внутри Overlay'); continue; } if (opts.absBottom && opts.absBottom.has(a.id)) F.insertChild(0, a); else F.appendChild(a); }
    st.containers.push(F.name);
  }

  // embed nodes lying fully inside a card frame (and above it) into that card
  function embed(S, opts, st) {
    const all = S.children.map(n => ({ n, x: n.x, y: n.y, w: n.width, h: n.height, z: S.children.indexOf(n), a: n.width * n.height }));
    const hosts = all.filter(h => canHost(h.n, opts) && (!isCrop(h.n) || h.n.children.length === 0));
    const moves = [];
    for (const e of all) {
      if (opts.abs.has(e.n.id)) continue;
      const cands = hosts.filter(h => h !== e && h.z < e.z && inside(e, h) && h.a > e.a);
      if (!cands.length) continue; cands.sort((a, b) => a.a - b.a); moves.push([e, cands[0]]);
    }
    // apply from outermost hosts; positions relative to host
    moves.sort((a, b) => a[0].z - b[0].z);
    for (const [e, h] of moves) {
      // host may itself have been moved inside another host: compute host absolute pos in S
      h.n.appendChild(e.n); e.n.x = e.x - h.x; e.n.y = e.y - h.y; st.embedded++;
    }
  }

  // recursively process frame tree bottom-up
  function deep(F, opts, st, depth) {
    const free = F.layoutMode === 'NONE';
    if (free) for (const c of [...F.children]) if (c.type === 'GROUP' && !opts.abs.has(c.id)) {
      const g = c; const fr = figma.createFrame(); fr.name = g.name; fr.fills = []; fr.clipsContent = false;
      const idx = F.children.indexOf(g); F.insertChild(idx, fr); fr.x = g.x; fr.y = g.y; fr.resize(g.width, g.height);
      for (const k of [...g.children]) { const ax = k.absoluteTransform[0][2] - fr.absoluteTransform[0][2], ay = k.absoluteTransform[1][2] - fr.absoluteTransform[1][2]; fr.appendChild(k); k.x = ax; k.y = ay; }
      st.groups++;
    }
    if (free) embed(F, opts, st);
    for (const c of [...F.children]) if (c.type === 'FRAME' && !opts.abs.has(c.id) && c.children.length) {
      if (c.layoutMode !== 'NONE') deep(c, opts, st, depth + 1);
      else if (!isCrop(c)) deep(c, opts, st, depth + 1);
      else if (!(c.children.length === 1 && isImg(c.children[0]))) st.combined.push(c.name + ': контент выходит за рамку — оставлен absolute');
    }
    if (free) container(F, opts, st);
    if (free && depth > 0 && F.layoutMode === 'VERTICAL' && F.primaryAxisSizingMode === 'FIXED' && F.paddingBottom > 0 && !opts.fixed) {
      const h = F.height; F.primaryAxisSizingMode = 'AUTO'; if (Math.abs(F.height - h) > 0.01) { F.primaryAxisSizingMode = 'FIXED'; F.resize(F.width, h); } else st.hug++;
    }
  }
  function run(sectionId, opts = {}) {
    return (async () => {
      const F = await figma.getNodeByIdAsync(sectionId);
      const o = { abs: new Set(opts.abs || []), absBottom: new Set(opts.absBottom || []), noEmbedIntoEffects: !!opts.noEmbedIntoEffects, fixed: !!opts.fixed };
      const st = { fill: 0, wraps: 0, blocks: 0, embedded: 0, groups: 0, hug: 0, overlays: [], absolute: [], combined: [], containers: [] };
      deep(F, o, st, 0);
      return st;
    })();
  }

  // ---------- verification helpers ----------
  function fnv(bytes) { let h = 0x811c9dc5; for (let i = 0; i < bytes.length; i++) { h ^= bytes[i]; h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16) + ':' + bytes.length; }
  const getPD = k => JSON.parse(figma.root.getPluginData(k) || '{}');
  const setPD = (k, v) => figma.root.setPluginData(k, JSON.stringify(v));
  async function backup(ids) {
    await figma.loadAllPagesAsync();
    let pg = figma.root.children.find(p => p.name === '_Backup 3.3'); if (!pg) { pg = figma.createPage(); pg.name = '_Backup 3.3'; }
    const BK = getPD('BK'); const out = {};
    let y = pg.children.reduce((m, n) => Math.max(m, n.y + n.height + 200), 0);
    for (const id of ids) { if (BK[id] && await figma.getNodeByIdAsync(BK[id])) { out[id] = BK[id]; continue; } const n = await figma.getNodeByIdAsync(id); const c = n.clone(); pg.appendChild(c); c.x = 0; c.y = y; y += c.height + 200; c.name = 'BK ' + id + ' ' + n.name; BK[id] = c.id; out[id] = c.id; }
    setPD('BK', BK); return out;
  }
  async function hash(id) { const n = await figma.getNodeByIdAsync(id); const sc = n.height > 3000 ? 0.5 : 1; return fnv(await n.exportAsync({ format: 'PNG', constraint: { type: 'SCALE', value: sc } })); }
  // export-only: store "before" hash of section and check backup validity
  async function before(ids) { const H0 = getPD('H0'), BK = getPD('BK'), out = {}; for (const id of ids) { const a = await hash(id); H0[id] = a; const b = BK[id] ? await hash(BK[id]) : null; out[id] = { h: a, backupValid: a === b }; } setPD('H0', H0); return out; }
  // export-only: compare current hash with stored "before"
  async function check(ids) { const H0 = getPD('H0'), out = {}; for (const id of ids) { const a = await hash(id); out[id] = a === H0[id] ? 'SAME' : 'DIFF ' + a + ' vs ' + H0[id]; } return out; }
  // restore section from backup (edit)
  async function restore(id) { const BK = getPD('BK'); const n = await figma.getNodeByIdAsync(id), b = await figma.getNodeByIdAsync(BK[id]); const c = b.clone(); const par = n.parent, idx = par.children.indexOf(n); par.insertChild(idx, c); c.name = n.name; n.remove(); return c.id; }
  return { run, backup, hash, fnv, before, check, restore };
})();
'AL3 loaded';
