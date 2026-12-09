// Хелперы для сборки вариантов страницы 404 (figma-console, Desktop Bridge).
// Хранится в figma.root.getPluginData('P404'), подгружается через eval и возвращает объект L.
(async () => {
  const L = {};
  L.V = {}; for (const v of await figma.variables.getLocalVariablesAsync()) L.V[v.name] = v;
  L.S = {}; for (const s of await figma.getLocalTextStylesAsync()) L.S[s.name] = s;
  for (const st of ['Regular', 'Medium', 'Bold', 'Semi Bold', 'Italic']) await figma.loadFontAsync({ family: 'Inter', style: st });
  L.paint = (name) => figma.variables.setBoundVariableForPaint({ type: 'SOLID', color: { r: 0, g: 0, b: 0 } }, 'color', L.V[name]);
  L.al = (name, dir, o = {}) => {
    const f = figma.createFrame(); f.name = name; f.layoutMode = dir;
    f.primaryAxisSizingMode = 'AUTO'; f.counterAxisSizingMode = 'AUTO';
    f.itemSpacing = o.gap || 0; f.paddingTop = o.pt || 0; f.paddingRight = o.pr || 0; f.paddingBottom = o.pb || 0; f.paddingLeft = o.pl || 0;
    f.fills = []; f.clipsContent = false; f.strokesIncludedInLayout = false; return f;
  };
  L.txt = async (name, chars, style, color, w) => {
    const t = figma.createText(); t.name = name; t.characters = chars;
    await t.setTextStyleIdAsync(L.S[style].id); t.fills = [L.paint(color)];
    if (w) { t.textAutoResize = 'HEIGHT'; t.resize(w, t.height); }
    return t;
  };
  // Заменить подпись, сохранив начертание стрелки «↗» (Regular + ↗ Medium).
  L.setLabel = async (fr, s) => {
    const t = fr.type === 'TEXT' ? fr : fr.findOne(n => n.type === 'TEXT');
    for (const f of t.getRangeAllFontNames(0, t.characters.length)) await figma.loadFontAsync(f);
    const old = t.characters;
    if (old.endsWith('↗') && s.endsWith('↗')) {
      const oldPrefix = old.length - 1, np = s.slice(0, -1);
      t.insertCharacters(0, np, 'AFTER');
      t.deleteCharacters(np.length, np.length + oldPrefix);
    } else {
      t.insertCharacters(0, s, 'AFTER');
      t.deleteCharacters(s.length, s.length + old.length);
    }
    return t;
  };
  L.nav = async (node, dest) => node.setReactionsAsync([{ trigger: { type: 'ON_CLICK' }, actions: [{ type: 'NODE', destinationId: dest, navigation: 'NAVIGATE', transition: { type: 'DISSOLVE', easing: { type: 'EASE_OUT' }, duration: 0.3 }, resetScrollPosition: true, resetVideoPosition: false, resetInteractiveComponents: false }] }]);
  L.DEST = {
    D: { home: '2001:3', services: '2001:4', approach: '2001:5', cases: '2004:84', about: '2001:6' },
    M: { home: '2029:2084', services: '2029:2338', approach: '2029:2512', cases: '2029:2764', about: '2029:2951' },
  };
  // Каркас экрана: фон bg/page, Main (AL), Footer, Header (absolute, fixed).
  L.screen = async (mob, name, mainOpts) => {
    const fr = L.al(name, 'VERTICAL'); fr.fills = [L.paint('bg/page')];
    fr.counterAxisSizingMode = 'FIXED'; fr.resize(mob ? 390 : 1440, 100); fr.primaryAxisSizingMode = 'AUTO';
    const main = L.al('Main', 'VERTICAL', mainOpts); fr.appendChild(main); main.layoutSizingHorizontal = 'FILL';
    const footSet = await figma.getNodeByIdAsync('2029:1809');
    const foot = footSet.children.find(c => c.name.includes(mob ? 'Mobile' : 'Desktop'));
    const ft = foot.createInstance(); fr.appendChild(ft); ft.layoutSizingHorizontal = 'FILL';
    const hdr = await figma.getNodeByIdAsync(mob ? '2029:1764' : '2010:26');
    const hd = hdr.createInstance(); fr.appendChild(hd); hd.layoutPositioning = 'ABSOLUTE'; hd.x = mob ? 16 : 50; hd.y = mob ? 16 : 38;
    fr.numberOfFixedChildren = 0;
    return { fr, main };
  };
  L.badge = async (s) => { const b = (await figma.getNodeByIdAsync('2050:3346')).clone(); b.name = 'Badge / ' + s; await L.setLabel(b, s); return b; };
  L.btnAccent = async (s) => { const b = (await figma.getNodeByIdAsync('9:33')).clone(); b.name = 'Button / ' + s.replace(' ↗', ''); await L.setLabel(b, s); return b; };
  L.btnGlass = async (s) => { const b = (await figma.getNodeByIdAsync('9:27')).clone(); b.name = 'Button / Glass / ' + s.replace(' ↗', ''); await L.setLabel(b, s); return b; };
  L.fullWidthBtn = (b) => { b.layoutSizingHorizontal = 'FILL'; b.counterAxisAlignItems = 'CENTER'; b.primaryAxisAlignItems = 'CENTER'; if (b.height < 44) b.minHeight = 44; };
  return L;
})()
