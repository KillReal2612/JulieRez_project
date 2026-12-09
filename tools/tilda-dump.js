async () => {
  for (let y = 0; y < document.body.scrollHeight; y += 400) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 120)); }
  const pick = e => e.getAttribute('data-original') || e.getAttribute('data-img-zoom-url') || (e.tagName === 'IMG' ? e.src : null) || ((e.style && e.style.backgroundImage || '').match(/url\("?([^")]+)/) || [])[1];
  return { title: document.title, url: location.href, recs: [...document.querySelectorAll('.t-rec')].filter(r => r.getAttribute('data-record-type') !== '456').map(r => {
    let gal = [];
    r.querySelectorAll('[data-field-imgs-value]').forEach(e => { try { gal.push(...JSON.parse(e.getAttribute('data-field-imgs-value')).map(i => i.li_img)); } catch (x) {} });
    const imgs = [...new Set([...r.querySelectorAll('[data-original],img,[style*=background]')].map(pick).filter(u => u && u.includes('tildacdn') && !u.includes('/resize/') && !u.includes('-/empty/')))];
    const yt = [...new Set((r.innerHTML.match(/youtube\.com\/embed\/([A-Za-z0-9_-]{11})/g) || []).map(s => s.slice(-11)))];
    return { id: r.id, type: r.getAttribute('data-record-type'), text: r.innerText.trim(), html_lists: [...r.querySelectorAll('ul,ol')].map(u => [...u.querySelectorAll('li')].map(li => li.innerText.trim())), gal, imgs, yt, links: [...new Set([...r.querySelectorAll('a')].map(a => a.href))] };
  }) };
}
