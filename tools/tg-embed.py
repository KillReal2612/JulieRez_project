# -*- coding: utf-8 -*-
"""Scrape Telegram channel posts via embed widget: photos (album), text, date.
Usage: python3 tg-embed.py <channel> <outdir> <id> [<id> ...]
Writes <outdir>/posts.json and <outdir>/<id>_NN.jpg"""
import sys, re, json, time, html, urllib.request, os

ch, out = sys.argv[1], sys.argv[2]
ids = sys.argv[3:]
os.makedirs(out, exist_ok=True)
UA = {'User-Agent': 'Mozilla/5.0 (Macintosh) AppleWebKit/537.36 Chrome/120 Safari/537.36'}

def get(url):
    for k in range(4):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30).read()
        except Exception as e:
            time.sleep(2 + 3 * k)
    raise RuntimeError('fail ' + url)

def text_of(h):
    m = re.search(r'<div class="tgme_widget_message_text[^"]*"[^>]*>(.*?)</div>', h, re.S)
    if not m:
        return ''
    s = m.group(1)
    s = re.sub(r'<i class="emoji"[^>]*><b>(.*?)</b></i>', r'\1', s, flags=re.S)
    s = re.sub(r'<br\s*/?>', '\n', s)
    s = re.sub(r'<[^>]+>', '', s)
    return html.unescape(s).strip()

res = []
for i in ids:
    h = get(f'https://t.me/{ch}/{i}?embed=1&mode=tme').decode('utf-8')
    photos = re.findall(r"tgme_widget_message_photo_wrap[^>]*background-image:url\('([^']+)'\)", h)
    videos = len(re.findall(r'tgme_widget_message_video_player', h))
    date = (re.search(r'<time datetime="([^"]+)"', h) or [None, None])[1]
    files = []
    for k, u in enumerate(photos, 1):
        fn = f'{out}/{i}_{k:02d}.jpg'
        if not os.path.exists(fn):
            open(fn, 'wb').write(get(u))
        files.append(fn)
    res.append({'id': int(i), 'url': f'https://t.me/{ch}/{i}', 'date': date, 'text': text_of(h), 'videos': videos, 'files': files})
    print(i, len(photos), 'photos', videos, 'videos', date, flush=True)
    time.sleep(1.2)
json.dump(res, open(f'{out}/posts.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
