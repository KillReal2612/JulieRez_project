import slideIds from '@/data/slide-ids.json';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const registered = new Map(Object.entries(slideIds));
// Новые локальные изображения без записи в реестре. CMS передаёт явный id.
function frameKey(file: string) {
  const known = registered.get(file);
  if (known) return known;
  const bytes = readFileSync(resolve(process.cwd(), '../assets-optimized', file));
  const key = createHash('sha256').update(bytes).digest('hex').slice(0, 24);
  registered.set(file, key);
  return key;
}

export function stableId(value: string) {
  if (!value || !/^[a-zA-Z0-9_-]+$/.test(value)) throw new Error('Invalid content ID ' + value);
  return value;
}

// Только на стороне Astro. Ключи кадров не зависят от позиции, CDN и ширины картинки.
export function work(type: string, item: string, project: string, category: string, files: readonly (string | { id: string })[]) {
  [type, item, project, category].forEach(stableId);
  const portfolio_id = type + '_' + item;
  const frames = files.map(file => portfolio_id + '_' + stableId(typeof file === 'string' ? frameKey(file) : file.id));
  if (!frames.length || new Set(frames).size !== frames.length) throw new Error('Missing or duplicate frames in ' + portfolio_id);
  return JSON.stringify({
    portfolio_id, portfolio_category: category, project_id: project, content_type: type,
    item_id: item, portfolio_type: type, frames,
  });
}

export function contactTrigger(id: string, source: string, label = 'Обсудить задачу', dialog = 'contact-dialog') {
  return {
    'data-modal-open': dialog, 'aria-haspopup': 'dialog' as const, 'aria-controls': dialog,
    'data-cta-id': stableId(id), 'data-cta-source': stableId(source), 'data-cta-text': label,
  };
}
