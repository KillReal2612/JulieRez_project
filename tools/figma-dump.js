// Компактный разбор узла Figma для вёрстки (вставлять в figma_execute целиком, поменяв NODE_ID и DEPTH).
// Выводит дерево: тип, имя, размер, позиция, Auto Layout, заливки (с переменными), обводки,
// радиус, эффект-стиль, прозрачность, текст + текстовый стиль, imageHash картинок.
const NODE_ID = '2001:3';
const DEPTH = 4;

const toHex = c => '#' + [c.r, c.g, c.b].map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
const eff = Object.fromEntries((await figma.getLocalEffectStylesAsync()).map(s => [s.id, s.name]));
const ts = Object.fromEntries((await figma.getLocalTextStylesAsync()).map(s => [s.id, s.name]));
const varName = async id => (await figma.variables.getVariableByIdAsync(id))?.name ?? '?';

async function paints(list) {
  if (!Array.isArray(list)) return '';
  const out = [];
  for (const f of list) {
    if (f.visible === false) continue;
    if (f.type === 'SOLID') {
      const v = f.boundVariables?.color ? '{' + await varName(f.boundVariables.color.id) + '}' : '';
      out.push(toHex(f.color) + '@' + Math.round((f.opacity ?? 1) * 100) + v);
    } else if (f.type === 'IMAGE') out.push('IMG:' + f.imageHash + ':' + f.scaleMode);
    else if (f.type.startsWith('GRADIENT')) out.push(f.type.replace('GRADIENT_', 'G-') + '[' + f.gradientStops.map(s => toHex(s.color) + '@' + Math.round(s.color.a * 100)).join(',') + ']');
    else out.push(f.type);
  }
  return out.join('+');
}

async function dump(n, depth, lines) {
  const p = ['  '.repeat(depth) + n.type + ' "' + n.name + '" #' + n.id, Math.round(n.width) + 'x' + Math.round(n.height), '@' + Math.round(n.x) + ',' + Math.round(n.y)];
  if (n.layoutMode && n.layoutMode !== 'NONE') p.push(`AL:${n.layoutMode[0]} gap${n.itemSpacing} pad${n.paddingTop}/${n.paddingRight}/${n.paddingBottom}/${n.paddingLeft} ${n.primaryAxisAlignItems}/${n.counterAxisAlignItems}${n.layoutWrap === 'WRAP' ? ' wrap' : ''}`);
  const f = await paints(n.fills); if (f) p.push('fill ' + f);
  const s = await paints(n.strokes); if (s) p.push('stroke ' + s + ' w' + String(n.strokeWeight));
  if (n.cornerRadius) p.push('r' + (typeof n.cornerRadius === 'number' ? n.cornerRadius : [n.topLeftRadius, n.topRightRadius, n.bottomRightRadius, n.bottomLeftRadius].join('/')));
  if (n.effectStyleId) p.push('fx ' + (eff[n.effectStyleId] || '?'));
  else if (n.effects?.length) p.push('fx ' + n.effects.filter(e => e.visible).map(e => e.type + (e.radius ? e.radius : '')).join(','));
  if (n.opacity !== undefined && n.opacity < 1) p.push('op' + Math.round(n.opacity * 100));
  if (n.rotation) p.push('rot' + Math.round(n.rotation));
  if (n.visible === false) p.push('HIDDEN');
  if (n.type === 'INSTANCE') { const mc = await n.getMainComponentAsync(); if (mc) p.push('⇢ ' + (mc.parent?.type === 'COMPONENT_SET' ? mc.parent.name + ' [' + mc.name + ']' : mc.name)); }
  if (n.type === 'TEXT') p.push(JSON.stringify(n.characters) + ' ' + (typeof n.textStyleId === 'string' ? ts[n.textStyleId] || '' : 'mixed') + (n.textStyleId ? '' : ' ' + String(n.fontName?.style) + ' ' + String(n.fontSize)));
  if (n.reactions?.length) p.push('→ ' + n.reactions.map(r => (r.actions || [r.action]).filter(Boolean).map(a => a.type === 'NODE' ? a.navigation + ':' + a.destinationId : a.type + (a.url ? ':' + a.url : '')).join(',')).join(';'));
  lines.push(p.join(' | '));
  if ('children' in n && depth < DEPTH && n.type !== 'INSTANCE') for (const c of n.children) await dump(c, depth + 1, lines);
  else if (n.type === 'INSTANCE' && depth < DEPTH) for (const c of n.children) await dump(c, depth + 1, lines);
}

const lines = [];
await dump(await figma.getNodeByIdAsync(NODE_ID), 0, lines);
return lines.join('\n');
