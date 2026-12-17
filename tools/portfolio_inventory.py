"""Generate the analytics directory from the running local Astro dev server."""
import json
import re
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit, quote
from urllib.request import urlopen
from urllib.error import HTTPError

ROOT = Path(__file__).resolve().parents[1]
cases, categories, pages, details = {}, {}, {}, {}
works, links = [], []


def claim(group, value, where):
    if not value or not re.fullmatch(r'[A-Za-z0-9_-]+', value) or value in group:
        raise ValueError(f'{where}: missing, invalid or duplicate ID {value!r}')
    group.add(value)
    return value


class Inventory(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.path = path
        self.label = self.category = self.title = ''
        self.keys = {}
        self.in_title = False
        self.current = self.dialog = None
        self.cards, self.dialogs = set(), set()

    def handle_data(self, data):
        if self.in_title:
            self.title += data

    def unique(self, kind, value):
        return claim(self.keys.setdefault(kind, set()), value, self.path + ' ' + kind)

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'title':
            self.in_title = True
        if tag == 'body':
            pid = self.unique('page', a.get('data-page-id'))
            kind = a['data-page-type']
            assert a['data-page-path'] == self.path, (self.path, a)
            assert pid not in pages and kind in {'system', 'portfolio', 'case', 'article', 'page'}, a
            pages[pid] = self.path
            title = self.title.split('|')[0].strip()
            if kind == 'case':
                key = self.unique('case', a.get('data-case-id'))
                assert key not in cases, key
                cases[key] = (title, self.unique('project', a.get('data-project-id')), self.path)
            if kind == 'portfolio':
                categories[pid] = (title, self.path)
        for marker, attr in [('data-contact-form','data-form-id'), ('data-cta-source','data-cta-id'),
                             ('data-section-id','data-section-id'), ('data-fmt-tab','data-fmt-tab'),
                             ('data-fmt-panel','data-fmt-panel')]:
            if marker in a:
                self.unique(attr, a.get(attr))
        if 'data-key-case' in a or 'data-practice' in a:
            key = a.get('data-practice') or a.get('data-case-id')
            links.append((key, a.get('data-project-id'), urlsplit(a['href']).path.rstrip('/')))
        trigger = a.get('data-modal-open')
        if trigger and 'data-cta-id' not in a:
            self.cards.add(trigger)
        if tag == 'dialog':
            self.dialog = self.unique('dialog', a.get('id'))
        if 'data-work' in a:
            item = json.loads(a['data-work'])
            if self.dialog:
                self.dialogs.add(self.dialog)
            if a.get('data-url'):
                assert a['data-url'] not in details
                details[a['data-url']] = item['portfolio_id']
            item.update(title=a['data-work-title'], path=self.path, count=0)
            works.append(item)
            self.current = item
        if self.current and ('data-slide' in a or 'data-yg-slide' in a or 'strip__item' in a.get('class', '').split()):
            self.current['count'] += 1
        if 'rsec' in a.get('class', '').split():
            self.category = a['id']
        if 'data-project-label' in a:
            self.label = a['data-project-label']
        if 'data-vk' in a:
            works.append(dict(portfolio_id=a['data-portfolio-id'], content_type='video',
                              project_id=a['data-project-id'], portfolio_category=a['data-category'],
                              title=' · '.join(filter(None, [self.label, self.category or a['data-category'], a['data-title']])),
                              path=self.path, frames=[], count=0))

    def handle_endtag(self, tag):
        if tag == 'title':
            self.in_title = False
        if tag == 'dialog':
            self.current = self.dialog = None


def row(*values):
    return '| ' + ' | '.join(' '.join(str(v).split()).replace('|', '&#124;') for v in values) + ' |'


root = ROOT / 'site/src/pages'
for file in sorted(root.rglob('*.astro')):
    if '[' in file.name:
        continue
    path = '/' + file.relative_to(root).with_suffix('').as_posix()
    if path.endswith('/index'):
        path = path[:-6] or '/'
    parser = Inventory(path)
    try:
        response = urlopen('http://127.0.0.1:4321' + quote(path), timeout=30)
    except HTTPError as error:
        if path != '/404' or error.code != 404:
            raise
        response = error
    with response:
        parser.feed(response.read().decode())
    parser.close()
    assert 'page' in parser.keys, path
    assert parser.cards == parser.dialogs, (path, parser.cards ^ parser.dialogs)
    assert parser.keys.get('data-fmt-tab') == parser.keys.get('data-fmt-panel'), path

for key, project, dest in links:
    if project:
        assert cases[key][1:] == (project, dest), key
    else:
        assert categories[key][1] == dest, key
for path, key in details.items():
    assert key not in pages and path not in pages.values(), key
    pages[key] = path

keys, frames = set(), set()
for w in works:
    claim(keys, w['portfolio_id'], w['path'])
    for field in ('content_type', 'project_id', 'portfolio_category'):
        claim(set(), w[field], w['portfolio_id'] + ' ' + field)
    for frame in w['frames']:
        claim(frames, frame, w['portfolio_id'])
counts = Counter(w['content_type'] for w in works)
out = ['# Справочник работ julierez.ru', '', 'Обновление из корня проекта при запущенном Astro dev — `python3 tools/portfolio_inventory.py`. Идентификаторы берутся из разметки сайта. Подписи для поиска остаются в справочнике и не входят в параметры целей.', '',
       '## Кейсы', '', row('Кейс','case_id','project_id','Страница'), row(*['---']*4)]
for k, (title, project, path) in cases.items():
    out.append(row(title, k, project, path))
out += ['', '## Разделы', '', row('Название','page_id','Путь'), row('---','---','---')]
for k, (title, path) in categories.items():
    out.append(row(title, k, path))
out += ['', '## Работы', '', f'Всего {len(works)} работ и {len(frames)} кадров, включая одиночные изображения. Для серии из двух и более кадров series_id равен series_ + portfolio_id. Для видео video_id равен части после video_. Для поиска используйте полный идентификатор.', '']
names = dict([('visual','Визуал'),('shoots','Съёмки'),('stories','Сторис'),('posts','Публикации'),('carousel','Карусель внутри кейса'),('video','Видео')])
for kind in sorted(counts):
    name = names.get(kind, kind)
    out += [f'### {name} · {counts[kind]}', '', row('Название','portfolio_id','project_id','portfolio_category','Страница','Кадров'), row(*['---']*6)]
    for w in works:
        if w['content_type'] != kind:
            continue
        assert w['count'] == len(w['frames']), w['portfolio_id']
        out.append(row(w['title'],w['portfolio_id'],w['project_id'],w['portfolio_category'],w['path'],w['count'] or '—'))
    out.append('')
out += ['## Кадры в порядке показа', '', row('portfolio_id','slide_index','slide_id'), row('---','---','---')]
for w in works:
    for index, key in enumerate(w['frames'], 1):
        out.append(row(w['portfolio_id'],index,key))
(ROOT / 'docs/PORTFOLIO_INVENTORY.md').write_text('\n'.join(out) + '\n', encoding='utf-8')
print(counts, len(works), len(frames), len(pages), "pages")
