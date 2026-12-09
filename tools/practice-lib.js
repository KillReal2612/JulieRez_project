// Helpers for practice pages (Визуал / Съемки / Reels / Дизайн). Stored in figma.root pluginData 'PLIB', loaded via eval.
globalThis.PL = (() => {
  let vars, ts, es;
  async function init() {
    for (const st of ['Bold', 'Regular', 'Medium', 'Semi Bold']) await figma.loadFontAsync({ family: 'Inter', style: st });
    vars = await figma.variables.getLocalVariablesAsync(); ts = await figma.getLocalTextStylesAsync(); es = await figma.getLocalEffectStylesAsync();
    await figma.loadAllPagesAsync();
  }
  const V = n => vars.find(v => v.name === n);
  const TS = n => ts.find(s => s.name === n);
  const ES = n => es.find(s => s.name === n);
  const paint = n => [figma.variables.setBoundVariableForPaint({ type: 'SOLID', color: { r: 1, g: 1, b: 1 } }, 'color', V(n))];
  const rad = (n, name) => { for (const k of ['topLeftRadius', 'topRightRadius', 'bottomLeftRadius', 'bottomRightRadius']) n.setBoundVariable(k, V(name)); };
  const F = (name, dir, gap, pad) => { const f = figma.createFrame(); f.name = name; f.fills = []; f.clipsContent = false; f.layoutMode = dir; f.itemSpacing = gap || 0; const p = pad || [0, 0, 0, 0]; [f.paddingTop, f.paddingRight, f.paddingBottom, f.paddingLeft] = p; f.primaryAxisSizingMode = 'AUTO'; f.counterAxisSizingMode = 'AUTO'; return f; };
  async function T(chars, style, color, name) { const t = figma.createText(); t.characters = chars; await t.setTextStyleIdAsync(TS(style).id); t.fills = paint(color); t.name = name || 'Text'; return t; }
  async function badge(text, fill, mobile) { const b = F('Badge / ' + text, 'VERTICAL', 0, mobile ? [10, 16, 10, 16] : [12, 27, 12, 27]); b.fills = paint(fill); rad(b, 'radius/button'); b.strokes = paint('border/glass-soft'); b.strokeWeight = 1; b.strokesIncludedInLayout = false; b.appendChild(await T(text, mobile ? 'Mobile/Body/L Bold' : 'Body/L Bold', 'text/body', 'Label')); return b; }
  const IMG = (h, mode) => [{ type: 'IMAGE', scaleMode: mode || 'FILL', imageHash: h }];
  const DISS = { type: 'DISSOLVE', easing: { type: 'EASE_OUT' }, duration: 0.25 };
  const SA = { type: 'SCROLL_ANIMATE', easing: { type: 'EASE_OUT' }, duration: 0.4 };
  async function nav(node, dest, how) { await node.setReactionsAsync([{ trigger: { type: 'ON_CLICK' }, actions: [{ type: 'NODE', destinationId: dest, navigation: how || 'NAVIGATE', transition: how === 'SCROLL_TO' ? SA : DISS, ...(how === 'NAVIGATE' || !how ? { resetScrollPosition: true } : {}) }] }]); }
  async function closeOn(node) { await node.setReactionsAsync([{ trigger: { type: 'ON_CLICK' }, actions: [{ type: 'CLOSE' }] }]); }
  // Screen shell cloned from «Визуал»: heading + other practices + form/footer/header
  async function screen(opts) {
    const mobile = opts.mobile; const src = await figma.getNodeByIdAsync(mobile ? '2050:3633' : '2050:3343');
    const page = src.parent; const scr = figma.createFrame(); scr.name = opts.name; page.appendChild(scr); scr.x = opts.x; scr.y = opts.y; scr.fills = paint('bg/page');
    scr.layoutMode = 'VERTICAL'; scr.primaryAxisSizingMode = 'AUTO'; scr.counterAxisSizingMode = 'FIXED'; scr.resize(mobile ? 390 : 1440, 100); scr.paddingTop = mobile ? 0 : 45; scr.clipsContent = true;
    const srcSec = src.children[0];
    const sec = F(opts.title, 'VERTICAL', srcSec.itemSpacing, [srcSec.paddingTop, srcSec.paddingRight, srcSec.paddingBottom, srcSec.paddingLeft]); sec.fills = paint('bg/page'); scr.appendChild(sec); sec.layoutSizingHorizontal = 'FILL';
    const head = srcSec.findOne(n => n.name === 'Heading').clone(); sec.appendChild(head);
    const h1 = head.findOne(n => n.name === 'Title'); h1.characters = opts.title;
    if (opts.subtitle) { const st = await T(opts.subtitle, mobile ? 'Mobile/Body/L Regular' : 'Body/L Regular', 'text/secondary', 'Subtitle'); head.appendChild(st); }
    const body = F('Content', 'VERTICAL', mobile ? 24 : 48); sec.appendChild(body); body.layoutSizingHorizontal = 'FILL';
    const op = srcSec.findOne(n => n.name === 'Block / Другие практики').clone(); sec.appendChild(op); op.layoutSizingHorizontal = 'FILL';
    for (const c of ['Form / Contact', 'Footer']) { const k = src.children.find(n => n.name === c).clone(); scr.appendChild(k); k.layoutSizingHorizontal = 'FILL'; }
    const hdr = src.children.find(n => n.name.startsWith('Header')).clone(); scr.appendChild(hdr); hdr.layoutPositioning = 'ABSOLUTE'; hdr.x = mobile ? 16 : 50; hdr.y = mobile ? 16 : 38; scr.numberOfFixedChildren = 1;
    // header scroll-to-form retarget
    const srcForm = src.children.find(n => n.name === 'Form / Contact'), form = scr.children.find(n => n.name === 'Form / Contact');
    for (const n of [hdr, ...hdr.findAll(() => true)]) { if (!n.reactions || !n.reactions.length) continue; const rs = JSON.parse(JSON.stringify(n.reactions)); let ch = false; rs.forEach(q => (q.actions || []).forEach(a => { if (a.destinationId === srcForm.id) { a.destinationId = form.id; ch = true; } })); if (ch) await n.setReactionsAsync(rs); }
    return { scr, sec, body, op, head };
  }
  // modal shell: full viewport, backdrop CLOSE, dialog centered (desktop) / sheet (mobile) / dark viewer
  async function modal(opts) {
    const m = figma.createFrame(); m.name = opts.name; opts.page.appendChild(m); m.x = opts.x; m.y = opts.y;
    const W = opts.mobile ? 390 : 1440, H = opts.mobile ? 844 : 900; m.resize(W, H); m.fills = paint(opts.fill || 'bg/overlay'); m.clipsContent = true;
    m.layoutMode = 'VERTICAL'; m.primaryAxisAlignItems = opts.mobile && !opts.full ? 'MAX' : 'CENTER'; m.counterAxisAlignItems = 'CENTER'; m.primaryAxisSizingMode = 'FIXED'; m.counterAxisSizingMode = 'FIXED';
    const bd = figma.createRectangle(); bd.name = 'Backdrop'; bd.fills = []; m.appendChild(bd); bd.layoutPositioning = 'ABSOLUTE'; bd.x = 0; bd.y = 0; bd.resize(W, H); bd.constraints = { horizontal: 'STRETCH', vertical: 'STRETCH' }; await closeOn(bd);
    return m;
  }
  async function closeBtn(parent, x, y) { const c = (await figma.getNodeByIdAsync('2050:3129')).createInstance(); parent.appendChild(c); c.layoutPositioning = 'ABSOLUTE'; c.x = x; c.y = y; await closeOn(c); return c; }
  return { init, V, TS, ES, paint, rad, F, T, badge, IMG, DISS, SA, nav, closeOn, screen, modal, closeBtn };
})();
