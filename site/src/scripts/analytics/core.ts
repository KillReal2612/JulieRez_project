import type { Conversion } from './context';
import { journey, journeySteps, startJourney, stopJourney } from './journey';

// Публичные маршруты — единственный источник URL, попадающих в счётчик.
export const counter = { id: 114972544, origin: 'https://julierez.ru' };
export const goals = {
  view: 'form_view', start: 'form_start', submit: 'form_submit', error: 'form_error',
  success: 'lead_success', cta: 'cta_click', contact: 'contact_click', service: 'service_open',
  case: 'case_click', portfolio: 'portfolio_open', section: 'section_view',
  slide: 'portfolio_slide_view', complete: 'portfolio_complete', close: 'portfolio_close',
  play: 'video_start', engaged: 'video_engaged',
} as const;

// Используем только опубликованные пути из шаблона, без query и фрагмента.
const meta = document.body.dataset;
const normalize = (path: string) => path.replace(/\.html$/, '').replace(/\/index$/, '/').replace(/\/+$/, '') || '/';
export function page() {
  const path = normalize(location.pathname);
  const detail = [...document.querySelectorAll<HTMLElement>('[data-work][data-url]')]
    .find(el => normalize(el.dataset.url!) === path);
  if (detail) {
    const { portfolio_id, project_id } = JSON.parse(detail.dataset.work!);
    return { page_path: path, page_id: String(portfolio_id), page_type: 'portfolio', project_id: String(project_id) };
  }
  return { page_path: normalize(meta.pagePath || '/404'), page_id: meta.pageId!, page_type: meta.pageType!,
    ...(meta.caseId ? { case_id: meta.caseId, project_id: meta.projectId! } : {}),
  };
}

export const consentKey = 'cookie_consent';
const visitKey = 'jr.visit.v1';
export type Choice = '1' | '0' | null;
export function choice(): Choice {
  try {
    const value = localStorage.getItem(consentKey);
    return value === '1' || value === '0' ? value : null;
  } catch { return null; }
}
const entry = page().page_path;
const query = new URLSearchParams(location.search);
const keys = ['utm_source','utm_medium','utm_campaign','utm_content','utm_term'];
// Новый визит или продолжение прошлого в той же вкладке — от этого зависит путь до заявки.
let freshVisit = true;
function visitContext() {
  freshVisit = true;
  const now = Date.now();
  const utm = Object.fromEntries(keys.filter(k => query.has(k)).map(k => [k, query.get(k)!.slice(0, 256)]));
  let origin = '';
  try { origin = new URL(document.referrer).origin; } catch { /* прямой заход */ }
  const internal = origin === location.origin;
  const referrer = internal ? '' : origin;
  const source = utm.utm_source || (referrer ? 'referral' : 'direct');
  let visit = { landing_page: entry, referrer, utm, source };
  try {
    const prev = JSON.parse(sessionStorage.getItem(visitKey) || 'null');
    if (prev?.visit?.utm && now - prev.at < 1800000 && !referrer && (internal || !Object.keys(utm).length)) {
      visit = { ...prev.visit, source: prev.visit.source || prev.visit.utm.utm_source || (prev.visit.referrer ? 'referral' : 'direct') };
      freshVisit = false;
    }
    sessionStorage.setItem(visitKey, JSON.stringify({ at: now, visit }));
  } catch { /* хранилище недоступно */ }
  return visit;
}
let visit: ReturnType<typeof visitContext> | undefined;
let clientID: string | undefined;
// Обновляем время визита при активности, не меняя первую точку входа.
let touched = 0;
function touch() {
  const at = Date.now();
  if (!visit || at - touched < 60000) return;
  touched = at;
  try { sessionStorage.setItem(visitKey, JSON.stringify({ at, visit })); } catch { /* только в памяти */ }
}
// В hit нет query (кроме UTM-меток входа) и внешнего referrer. В отчёт уходит только категория по схеме меток
// (как группы заявок в админке, api/src/Lead/SourceGroup.php): имя блогера, название чата и произвольные метки
// остаются вне счётчика — их видно в отчёте «Метки UTM». Категория чата, блогера и рекомендации берётся
// по каналу (utm_medium), поэтому новый блогер или чат из «UTM и ссылки» попадает в свою категорию без пересборки.
const ENTRY_TAGS: [string, RegExp][] = [
  ['direct_yandex', /^(direct_yandex|yandex_direct)$/],
  ['vk', /^(vk|vkontakte|vk\.com|vk_?ads|вк)/],
  ['telegram', /^(tg|telegram|t\.me)/],
  ['dzen', /^(dzen|zen)\b/],
  ['yandex', /^(yandex|ya|yd)/],
  ['google', /^(google|gads|adwords)/],
  ['avito', /^avito/],
  ['instagram', /^(instagram|insta|ig)\b/],
  ['hh', /^(hh|headhunter)\b/],
  ['threads', /^threads\b/],
  ['tiktok', /^(tiktok|tik_tok)\b/],
  ['youtube', /^(youtube|yt)\b/],
  ['max', /^max(_messenger)?$/],
  ['pinterest', /^pinterest\b/],
  ['email', /^(email|e_?mail|newsletter)\b/],
  ['offline', /^(offline|qr)\b/],
];
function entrySource() {
  const tag = visit?.utm?.utm_source;
  if (typeof tag === 'string' && tag) {
    const medium = String(visit?.utm?.utm_medium ?? '').trim().toLowerCase();
    if (medium === 'job_chat') return 'job_chats';
    if (medium.startsWith('influencer')) return 'influencer';
    if (medium === 'referral') return 'recommendation';
    const source = tag.trim().toLowerCase();
    return ENTRY_TAGS.find(([, re]) => re.test(source))?.[0] ?? 'other_tagged';
  }
  return visit?.referrer ? 'referral' : 'direct';
}
export function leadContext() {
  // Путь до заявки — только при согласии на аналитику, как источник и ClientID.
  return { ...visit, page: page().page_path, client_id: clientID, ...(active ? { journey: journeySteps() } : {}) };
}

type Ym = (id: number, method: string, ...args: unknown[]) => void;
const host = window as Window & { ym?: Ym };
const production = import.meta.env.PROD && location.origin === counter.origin &&
  !/^\/(admin|api)(\/|$)/.test(location.pathname);
let active = false;
let lastPath = '';
let generation = 0;
let pending: IArguments[] | undefined;
const leadKey = 'jr.confirmed.v1';
export function leadSaved(id: string, context: Conversion) {
  if (!active) return;
  // Идентификаторы остаются в пределах вкладки и не входят в параметры цели.
  try {
    const ids = JSON.parse(sessionStorage.getItem(leadKey) || '[]');
    if (Array.isArray(ids)) {
      if (ids.includes(id)) return;
      sessionStorage.setItem(leadKey, JSON.stringify([...ids.slice(-99), id]));
    }
  } catch { /* при недоступном storage защита остаётся в компоненте */ }
  track(goals.success, context);
}
const seen = new Set<string>();
export const enabled = () => active;
function call(method: string, ...args: unknown[]) {
  try {
    if (production) host.ym?.(counter.id, method, ...args);
    else if (import.meta.env.DEV && sessionStorage.getItem('jr.debug') === '1') {
      document.dispatchEvent(new CustomEvent('jr:analytics', { detail: { method, args } }));
    }
  } catch { /* недоступный счётчик не влияет на интерфейс */ }
}

function initCounter() {
  const src = 'https://mc.yandex.ru/metrika/tag.js?id=' + counter.id;
  if (!host.ym) {
    const queue = Object.assign(function () { queue.a.push(arguments); }, { a: [] as IArguments[], l: Date.now() });
    pending = queue.a;
    host.ym = queue;
  }
  if (![...document.scripts].some(s => s.src === src)) {
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.referrerPolicy = 'no-referrer';
    script.onload = () => { pending = undefined; };
    script.onerror = () => {
      pending?.splice(0);
      pending = undefined;
      script.remove();
      delete host.ym;
    };
    document.head.append(script);
  }
  call('init', {
    defer: true, ssr: true, accurateTrackBounce: true, webvisor: true, clickmap: false,
    trackLinks: false, ecommerce: false, sendTitle: false, trackHash: false,
    url: counter.origin + page().page_path + landingTags, referrer: '',
  });
}

// Пять UTM-меток адреса входа — единственная часть query, которая уходит в счётчик (отчёт «Метки UTM»).
// Только в первом hit страницы: по нему Метрика определяет источник визита.
const landingTags = (() => {
  const tags = new URLSearchParams();
  for (const key of keys) {
    const value = query.get(key)?.trim();
    if (value) tags.set(key, value.slice(0, 256));
  }
  const text = tags.toString();
  return text ? '?' + text : '';
})();

export function syncPage() {
  const params = page();
  if (!active || lastPath === params.page_path) return;
  const referer = lastPath ? counter.origin + lastPath : '';
  const tags = lastPath ? '' : landingTags;
  lastPath = params.page_path;
  seen.clear();
  call('hit', counter.origin + lastPath + tags, { referer, title: params.page_id, params });
  journey.page(params.page_path, pageTitle(params.page_type), params.page_type);
}

// Название для пути до заявки: открытая работа или заголовок страницы без «| Юлия Резниченко».
function pageTitle(type: string) {
  const dialog = type === 'portfolio' && document.querySelector('dialog[open][aria-labelledby]');
  const label = dialog ? document.getElementById(dialog.getAttribute('aria-labelledby')!)?.textContent : '';
  return label || document.title.split(' | ')[0];
}

export function track(event: typeof goals[keyof typeof goals], params: Record<string, string | number | undefined>, once?: string) {
  if (!active) return;
  syncPage();
  const key = event + ':' + once;
  if (once && seen.has(key)) return;
  if (once) seen.add(key);
  touch();
  call('reachGoal', event, { ...page(), entry_source: entrySource(), ...params });
  const text = (value: unknown) => (typeof value === 'string' ? value : undefined);
  if (event === goals.cta) journey.action('cta', text(params.cta_text), text(params.cta_source), text(params.service_id));
  else if (event === goals.service) journey.action('service', undefined, undefined, text(params.service_id));
  else if (event === goals.contact) journey.action('contact', undefined, text(params.channel));
}

export function setConsent(value: Choice, save = true) {
  if (save && value) {
    try { localStorage.setItem(consentKey, value); } catch { /* выбор действует до ухода */ }
  }
  if (value !== '1') {
    if (pending) pending.splice(0);
    else if (active) call('destruct');
    active = false;
    generation++;
    clientID = visit = undefined;
    stopJourney();
    try { sessionStorage.removeItem(visitKey); sessionStorage.removeItem(leadKey); } catch { /* storage отключён */ }
    if (production && value === '0') {
      for (const key of ['_ym_uid','_ym_d','_ym_isad','_ym_visorc']) {
        try {
          document.cookie = key + '=; Max-Age=0; Path=/';
          document.cookie = key + '=; Max-Age=0; Path=/; Domain=julierez.ru';
        } catch { /* cookies заблокированы */ }
      }
    }
  } else if (!active) {
    active = true;
    visit = visitContext();
    startJourney(freshVisit);
    const current = ++generation;
    if (production) {
      try { initCounter(); } catch { /* блокировщик */ }
    }
    syncPage();
    if (production) call('getClientID', (id: unknown) => {
      if (current === generation && typeof id === 'string' && /^\d{1,32}$/.test(id)) clientID = id;
    });
  }
  document.dispatchEvent(new Event('jr:consent'));
}
window.addEventListener('pageshow', event => {
  // Страница из BFCache могла пропустить отзыв согласия в другой вкладке.
  if (event.persisted) {
    setConsent(choice(), false);
    syncPage();
  }
});
window.addEventListener('storage', e => {
  if (e.key === consentKey || e.key === null) setConsent(choice(), false);
});
setConsent(choice(), false);
