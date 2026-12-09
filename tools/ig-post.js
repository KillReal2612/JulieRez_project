async () => {
  await new Promise(r => setTimeout(r, 1500));
  const b = [...document.querySelectorAll('button')].find(b => /Отклонить необязательные/.test(b.innerText)); if (b) { b.click(); await new Promise(r => setTimeout(r, 1000)); }
  const seen = new Map();
  const grab = () => { const art = document.querySelector('article') || document.querySelector('main'); [...art.querySelectorAll('img')].forEach(i => { const s = i.currentSrc || i.src; if (i.naturalWidth >= 1000 && (i.closest('ul') || i.closest('div[role="button"]') || true) && s.includes('cdninstagram')) { const k = s.split('?')[0].split('/').pop(); if (!seen.has(k)) seen.set(k, s); } }); };
  for (let k = 0; k < 20; k++) { grab(); const nx = document.querySelector('button[aria-label="Далее"],button[aria-label="Next"]'); if (!nx) break; nx.click(); await new Promise(r => setTimeout(r, 800)); }
  grab();
  return { url: location.href, desc: document.querySelector('meta[property="og:description"]')?.content || '', imgs: [...seen.values()] };
}
