// Публичные маршруты — единственный источник URL, попадающих в счётчик.
export const counter = { id: 114972544, origin: 'https://julierez.ru' };
export const goals = {
  view: 'form_view', start: 'form_start', submit: 'form_submit', error: 'form_error',
  success: 'lead_success', cta: 'cta_click', contact: 'contact_click', service: 'service_open',
  case: 'case_click', portfolio: 'portfolio_open', section: 'section_view',
  play: 'video_start', engaged: 'video_engaged',
} as const;

const routes = new Map<string, string>([
  ['/', 'home'], ['/about', 'about'], ['/approach', 'approach'], ['/services', 'services'],
  ['/cases', 'cases'], ['/privacy', 'privacy'], ['/404', 'not_found'],
  ...['acecase-b2b','acecase-b2c','personal-brand'].map(id => ['/cases/' + id, 'case_' + id] as const),
  ...['visual','shoots','reels','design','design/posts'].map(id => ['/practice/' + id, id.replace('/', '_')] as const),
]);
for (const el of document.querySelectorAll<HTMLElement>('[data-visual-modal][data-url]')) {
  if (el.dataset.url) routes.set(el.dataset.url, 'visual_' + el.dataset.slug);
}
export function page() {
  const path = location.pathname.replace(/\.html$/, '').replace(/\/index$/, '/').replace(/\/+$/, '') || '/';
  const page_path = routes.has(path) ? path : '/404';
  const page_type = page_path.startsWith('/cases/') ? 'case' : page_path.startsWith('/practice/') ? 'portfolio'
    : ['/404', '/privacy'].includes(page_path) ? 'system' : 'page';
  return { page_path, page_id: routes.get(page_path)!, page_type };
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
function visitContext() {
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
    }
    sessionStorage.setItem(visitKey, JSON.stringify({ at: now, visit }));
  } catch { /* хранилище недоступно */ }
  return visit;
}
let visit: ReturnType<typeof visitContext> | undefined;
let clientID: string | undefined;
export function leadContext() {
  return { ...visit, page: page().page_path, client_id: clientID };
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
export function leadSaved(id: string, form_id: string) {
  if (!active) return;
  // Идентификаторы остаются в пределах вкладки и не входят в параметры цели.
  try {
    const ids = JSON.parse(sessionStorage.getItem(leadKey) || '[]');
    if (Array.isArray(ids)) {
      if (ids.includes(id)) return;
      sessionStorage.setItem(leadKey, JSON.stringify([...ids.slice(-99), id]));
    }
  } catch { /* при недоступном storage защита остаётся в компоненте */ }
  track(goals.success, { form_id });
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
    defer: true, ssr: true, accurateTrackBounce: true, webvisor: false, clickmap: false,
    trackLinks: false, ecommerce: false, sendTitle: false, trackHash: false,
    url: counter.origin + page().page_path, referrer: '',
  });
}

export function syncPage() {
  const params = page();
  if (!active || lastPath === params.page_path) return;
  const referer = lastPath ? counter.origin + lastPath : '';
  lastPath = params.page_path;
  seen.clear();
  call('hit', counter.origin + lastPath, { referer, title: params.page_id, params });
}

export function track(event: typeof goals[keyof typeof goals], params: Record<string, string>, once?: string) {
  if (!active) return;
  syncPage();
  const key = event + ':' + once;
  if (once && seen.has(key)) return;
  if (once) seen.add(key);
  call('reachGoal', event, { ...page(), ...params });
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
  if (event.persisted) setConsent(choice(), false);
});
window.addEventListener('storage', e => {
  if (e.key === consentKey || e.key === null) setConsent(choice(), false);
});
setConsent(choice(), false);
