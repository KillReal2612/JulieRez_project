async () => {
  await new Promise(r => setTimeout(r, 1800));
  const og = document.querySelector('meta[property="og:image"]')?.content || '';
  const vid = document.querySelector('video'); const poster = vid ? (vid.getAttribute('poster') || '') : '';
  const imgs = [...document.querySelectorAll('img')].filter(i => (i.currentSrc || i.src).includes('cdninstagram') && i.naturalWidth >= 600).map(i => ({ w: i.naturalWidth, h: i.naturalHeight, src: i.currentSrc || i.src }));
  return { url: location.href, desc: document.querySelector('meta[property="og:description"]')?.content || '', og, poster, imgs: imgs.slice(0, 3) };
}
