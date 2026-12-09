async () => {
  for (let y = 0; y < document.body.scrollHeight; y += 500) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 80)); }
  window.scrollTo(0, 0);
  const out = { title: document.title, url: location.href, blocks: [] };
  for (const r of document.querySelectorAll('.t396')) {
    const art = r.querySelector('.t396__artboard'); const ab = art.getBoundingClientRect();
    const bgEl = r.querySelector('.t396__carrier'); const bg = bgEl && (bgEl.getAttribute('data-original') || '');
    const els = [...r.querySelectorAll('.t396__elem')].map(e => {
      const b = e.getBoundingClientRect(); const a = e.querySelector('.tn-atom'); const type = e.getAttribute('data-elem-type');
      let gal = null;
      if (type === 'gallery') { try { gal = JSON.parse(e.getAttribute('data-field-imgs-value') || '[]').map(i => i.li_img); } catch (x) { gal = []; } }
      let img = null;
      if (type === 'image') { const i = e.querySelector('img'); img = i && (i.getAttribute('data-original') || i.src); }
      if (type === 'shape') { const s = e.querySelector('.tn-atom'); const o = s && (s.getAttribute('data-original') || ''); if (o) img = o; }
      return { type, x: Math.round(b.left - ab.left), y: Math.round(b.top - ab.top), w: Math.round(b.width), h: Math.round(b.height), t: (a && a.innerText || '').trim(), gal, img };
    }).sort((a, b) => a.y - b.y || a.x - b.x);
    out.blocks.push({ bg, h: Math.round(ab.height), els: els.filter(e => e.t || (e.gal && e.gal.length) || e.img) });
  }
  out.other = [...document.querySelectorAll('.t-rec')].filter(r => !r.querySelector('.t396') && r.getAttribute('data-record-type') !== '456').map(r => ({ type: r.getAttribute('data-record-type'), t: r.innerText.trim().slice(0, 800), imgs: [...new Set([...r.querySelectorAll('[data-original],img')].map(i => i.getAttribute('data-original') || i.src).filter(u => u && u.includes('tildacdn') && !u.includes('/resize')))] }));
  return out;
}
