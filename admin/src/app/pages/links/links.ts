import { HttpErrorResponse } from '@angular/common/http';
import { NgTemplateOutlet } from '@angular/common';
import { Component, ElementRef, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { rxResource, takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { debounceTime, distinctUntilChanged, startWith } from 'rxjs';
import { LinkFilter, LinksService } from '../../core/links.service';
import { ApiError, ShortLink, ShortLinkFields } from '../../core/models';
import { MskPipe } from '../../core/msk';
import {
  ContentFormat, PLATFORMS, SITE_ORIGIN, SITE_PAGES, SourcePreset, UTM_HINTS, buildContent, campaignPresets, contentFormats,
  contentValue, formatsFor, isInfluencer, linkPresets, mediumPresets, parseContent, sourceGroups, termPresets,
} from '../../core/site';
import { Hint } from '../../shared/hint';
import { QrDialog } from './qr-dialog';
import { ClickStats } from './click-stats';
import { ClicksDialog } from './clicks-dialog';
import { PresetAdd } from './preset-add';
import { UtmPresetsService } from '../../core/presets.service';

const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'] as const;
type UtmKey = (typeof UTM_KEYS)[number];
const REQUIRED: UtmKey[] = ['utm_source', 'utm_medium', 'utm_campaign'];
const CUSTOM = 'custom';
const SLUG = /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/;
const SLUG_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const OFF_OPEN_KEY = 'jr-admin-links-off-open';
const VIEW_KEY = 'jr-admin-links-view';
const VIEWS = ['list', 'stats', 'create'] as const;
type View = (typeof VIEWS)[number];
/** Свой источник → основа идентификатора: латиница, цифры, дефисы (my_chat → my-chat). */
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 20).replace(/-+$/, '');
/**
 * Поле, которое форма заполняет сама (название, короткий идентификатор), пока его не переписали руками.
 * auto — последнее подставленное (null — у открытой ссылки своё значение, не трогаем);
 * seen — значение при прошлой проверке: если его правят руками (даже стирают), в этот раз не подставляем.
 */
class AutoField {
  auto: string | null = '';
  private seen = '';

  constructor(private readonly control: FormControl<string>) {}

  /** Подставить next, если поле всё ещё автоматическое. */
  offer(next: () => string): void {
    const value = this.control.value;
    const typed = value !== this.seen;
    this.seen = value;
    if (typed || this.auto === null || (value.trim() !== '' && value !== this.auto)) return;
    const v = next();
    this.auto = v;
    this.seen = v;
    if (v !== value) this.control.setValue(v);
  }

  /** Новая форма: значение снова автоматическое. */
  reset(): void {
    this.auto = '';
    this.seen = '';
  }

  /** Открыта ссылка: auto — её значение, если оно было собрано автоматически, иначе null. */
  adopt(auto: string | null): void {
    this.auto = auto;
    this.seen = this.control.value;
  }
}

const ERRORS: Record<string, Record<string, string>> = {
  name: { required: 'Назовите ссылку — так её проще найти в списке', too_long: 'Не длиннее 120 символов' },
  target: {
    required: 'Выберите страницу или впишите адрес',
    foreign_host: 'Только страницы julierez.ru',
    utm_in_target: 'Уберите utm_* из адреса — метки задаются полями ниже',
    invalid: 'Не похоже на адрес страницы сайта',
    too_long: 'Слишком длинный адрес',
  },
  slug: {
    invalid: 'Латиница, цифры и дефис, до 32 символов',
    taken: 'Такая ссылка уже есть — придумайте другую',
    reserved: 'Это адрес страницы сайта — придумайте другой',
    readonly: 'Идентификатор не меняется',
  },
  utm: { required: 'Обязательная метка', too_long: 'Не длиннее 100 символов', invalid: 'Недопустимые символы' },
};

/**
 * Раздел «UTM и ссылки»: генератор (сверху) и «Мои ссылки» (снизу).
 * Одна форма на создание и правку: «Изменить» и «Дублировать» в списке заполняют её строкой из списка.
 */
@Component({
  selector: 'app-links',
  imports: [ReactiveFormsModule, NgTemplateOutlet, MskPipe, Hint, QrDialog, PresetAdd, ClickStats, ClicksDialog],
  templateUrl: './links.html',
})
export class LinksPage {
  private readonly links = inject(LinksService);
  private readonly presets = inject(UtmPresetsService);

  protected readonly pages = SITE_PAGES;
  // Кнопки — встроенные (site.ts) и свои (UtmPresetsService), список обновляется сам
  protected readonly sourceGroups = sourceGroups;
  protected readonly mediums = mediumPresets;
  /** Подписи кнопок с датой — на момент открытия раздела; значение считается в момент нажатия. */
  protected readonly campaigns = computed(() => campaignPresets());
  protected readonly platforms = PLATFORMS;
  protected readonly terms = termPresets;
  protected readonly hints = UTM_HINTS;
  protected readonly utmKeys = UTM_KEYS;
  protected readonly CUSTOM = CUSTOM;
  protected readonly utmTitles: Record<UtmKey, string> = {
    utm_source: 'Источник', utm_medium: 'Канал', utm_campaign: 'Кампания', utm_content: 'Контент', utm_term: 'Ключевое слово',
  };
  protected readonly required = (key: UtmKey) => REQUIRED.includes(key);

  // ── Генератор ──────────────────────────────────────────────────────────
  protected readonly form = new FormGroup({
    page: new FormControl('/', { nonNullable: true }),
    url: new FormControl('', { nonNullable: true }),
    name: new FormControl('', { nonNullable: true }),
    slug: new FormControl('', { nonNullable: true }),
    utm_source: new FormControl('', { nonNullable: true }),
    utm_medium: new FormControl('', { nonNullable: true }),
    utm_campaign: new FormControl('', { nonNullable: true }),
    utm_content: new FormControl('', { nonNullable: true }),
    utm_term: new FormControl('', { nonNullable: true }),
  });
  private readonly value = toSignal(this.form.valueChanges.pipe(startWith(null)), { initialValue: null });
  protected readonly v = computed(() => (this.value(), this.form.getRawValue()));

  /** Ссылка, которую правим; null — новая. */
  protected readonly editing = signal<ShortLink | null>(null);
  protected readonly saving = signal(false);
  protected readonly failed = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly copied = signal<string | null>(null);
  private readonly serverErrors = signal<Record<string, string>>({});
  private readonly submitted = signal(false);
  /** Название собирается из страницы и меток и меняется вместе с ними («Главная · Даня Волк · Instagram, пост 19.12»). */
  private readonly autoName = new AutoField(this.form.controls.name);
  /** Короткий идентификатор новой ссылки — из источника и контента (mari-post-1912), свободный. */
  private readonly autoSlug = new AutoField(this.form.controls.slug);
  /** Был ли канал блогерским — при переключении приставка площадки в контенте добавляется или снимается. */
  private wasInfluencer = false;
  private lastFormatsKey = 'other';
  /** Форма заполняется ссылкой из списка — метки не поправляем. */
  private filling = false;

  /** Путь на сайте или ошибка — то же, что проверит сервер (ShortLinkInput::target). */
  protected readonly target = computed((): { path: string } | { error: string } => {
    const v = this.v();
    if (v.page !== CUSTOM) return { path: v.page };
    const raw = v.url.trim();
    if (!raw) return { error: 'required' };
    if (/\s/.test(raw)) return { error: 'invalid' };
    if (raw.startsWith('//') || raw.startsWith('/\\')) return { error: 'foreign_host' };
    let url: URL;
    try {
      url = new URL(raw.startsWith('/') ? SITE_ORIGIN + raw : /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : 'https://' + raw);
    } catch {
      return { error: 'invalid' };
    }
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.port) return { error: 'invalid' };
    if (!['julierez.ru', 'www.julierez.ru'].includes(url.hostname)) return { error: 'foreign_host' };
    if ([...url.searchParams.keys()].some((k) => k.toLowerCase().startsWith('utm_'))) return { error: 'utm_in_target' };
    let path = url.pathname.replace(/\.html$/, '');
    path = path === '/' ? '/' : path.replace(/\/+$/, '') || '/';
    if (path === '/index') path = '/';
    return { path: path + url.search + url.hash };
  });

  /** Полная ссылка с метками — как её соберёт сервер. */
  protected readonly fullUrl = computed(() => {
    const t = this.target();
    if ('error' in t) return null;
    const v = this.v();
    const [base, hash = ''] = t.path.split(/#(.*)/s, 2);
    const tags = UTM_KEYS.filter((k) => v[k].trim()).map((k) => `${k}=${encodeURIComponent(v[k].trim())}`).join('&');
    return SITE_ORIGIN + base + (tags ? (base.includes('?') ? '&' : '?') + tags : '') + (hash ? '#' + hash : '');
  });

  protected readonly shortPreview = computed(() => {
    const slug = this.editing()?.slug ?? this.v().slug.trim().toLowerCase();
    return 'julierez.ru/' + (slug || '…');
  });

  /** Есть несохранённые правки (для «Сохранить изменения»). */
  protected readonly dirty = computed(() => {
    const l = this.editing();
    if (!l) return true;
    const f = this.fields();
    return (Object.keys(f) as (keyof ShortLinkFields)[]).some((k) => k !== 'slug' && (f[k] ?? null) !== (l[k] ?? null));
  });

  // ── Мои ссылки ─────────────────────────────────────────────────────────
  protected readonly search = new FormControl('', { nonNullable: true });
  protected readonly filter = signal<LinkFilter>({ q: '', source: null, status: null });
  protected readonly list = rxResource({ params: () => this.filter(), stream: ({ params }) => this.links.list(params) });
  protected readonly sourceOptions = computed(() => {
    const present = this.list.hasValue() ? Object.keys(this.list.value().sources) : [];
    const current = this.filter().source;
    return current && !present.includes(current) ? [...present, current] : present;
  });
  /** Во вкладке «Все»: активные сверху, выключенные — в сворачиваемой группе (состояние запоминается). */
  protected readonly activeItems = computed(() => (this.list.hasValue() ? this.list.value().items.filter((l) => l.active) : []));
  protected readonly offItems = computed(() => (this.list.hasValue() ? this.list.value().items.filter((l) => !l.active) : []));
  protected readonly offOpen = signal(localStorage.getItem(OFF_OPEN_KEY) === '1');
  protected toggleOff(): void {
    this.offOpen.update((open) => !open);
    localStorage.setItem(OFF_OPEN_KEY, this.offOpen() ? '1' : '0');
  }
  /** Вкладки страницы: список ссылок и генератор отдельно (последняя открытая запоминается). */
  protected readonly view = signal<View>(VIEWS.find((v) => v === localStorage.getItem(VIEW_KEY)) ?? 'list');
  protected setView(view: View): void {
    this.view.set(view);
    localStorage.setItem(VIEW_KEY, view);
    window.scrollTo({ top: 0 });
  }
  /** Число ссылок на вкладке — все, без фильтров списка. */
  protected readonly total = computed(() => (this.allLinks.hasValue() ? this.allLinks.value().items.length : null));
  protected readonly statusTabs: { status: LinkFilter['status']; label: string }[] = [
    { status: null, label: 'Все' },
    { status: 'active', label: 'Активные' },
    { status: 'inactive', label: 'Выключенные' },
  ];

  /** Окно «Клики» ссылки: по числу кликов в списке или по строке во вкладке «Статистика». */
  protected readonly statsLink = signal<ShortLink | null>(null);
  protected openStats(id: number): void {
    const link = this.allLinks.value()?.items.find((l) => l.id === id);
    if (link) this.statsLink.set(link);
  }

  /** Окно правки: «Изменить» / «Дублировать» из списка открывают генератор поверх списка. */
  protected readonly modal = signal(false);
  private readonly editDialog = viewChild<ElementRef<HTMLDialogElement>>('editDialog');
  /** Недописанная ссылка во вкладке «Создать ссылку» — вернётся, когда окно правки закроют. */
  private draft: { value: ReturnType<LinksPage['form']['getRawValue']>; platform: string } | null = null;

  constructor() {
    this.presets.ensureLoaded();
    effect(() => {
      const dialog = this.editDialog()?.nativeElement;
      if (dialog && !dialog.open) {
        dialog.showModal();
        dialog.focus(); // фокус на само окно, а не на ✕ (иначе вокруг крестика рамка фокуса)
      }
    });
    this.search.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe((q) => this.filter.update((f) => ({ ...f, q: q.trim() })));
    // toSignal подписан раньше, поэтому v() и target() здесь уже свежие; повторный вызов после setValue ничего не меняет
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.syncContentPlatform();
      this.suggestAuto();
    });
    this.suggestAuto();
    // список занятых пришёл позже — предложенный идентификатор мог оказаться занят
    effect(() => {
      this.takenSlugs();
      untracked(() => this.suggestAuto());
    });
  }

  // ── Генератор: действия ────────────────────────────────────────────────
  /** Источник из схемы: ставит источник и его обычный канал. */
  protected applyPreset(preset: SourcePreset): void {
    this.form.patchValue({ utm_source: preset.source, utm_medium: preset.medium });
  }

  protected isPreset(preset: SourcePreset): boolean {
    return this.v().utm_source === preset.source;
  }

  /** Удалить свою кнопку: ссылки с этой меткой не меняются. */
  protected removePreset(id: number, label: string): void {
    if (!confirm(`Удалить кнопку «${label}»? Готовые ссылки не изменятся.`)) return;
    this.presets.remove(id).subscribe({ error: () => this.notice.set('Кнопка не удалилась — попробуйте ещё раз.') });
  }

  /** Кнопки под полями канала, кампании и ключевого слова: значение целиком. */
  protected setTag(key: UtmKey, value: string): void {
    this.form.controls[key].setValue(value);
  }

  protected hasTag(key: UtmKey, value: string): boolean {
    return this.v()[key] === value;
  }

  /** Блогер: площадку размещения пишем приставкой в контент. */
  protected readonly influencer = computed(() => isInfluencer(this.v().utm_medium));
  protected readonly platform = signal('tg');
  /** Ключ FORMATS_BY: у блогера — площадка, иначе — площадка источника. */
  private readonly formatsKey = computed(() => {
    const v = this.v();
    if (isInfluencer(v.utm_medium)) return this.platform();
    const preset = linkPresets().find((p) => p.source === v.utm_source.trim().toLowerCase());
    return preset?.formats ?? (v.utm_medium.trim() === 'job_chat' ? 'chat' : 'other');
  });
  protected readonly formats = computed(() => formatsFor(this.formatsKey()));
  /** Ключ площадки для своего формата: «только для Instagram». */
  protected readonly formatsScope = this.formatsKey;

  /** Ссылка для QR-кода: в контенте отметка _qr — сканы считаются отдельно от кликов по такой же ссылке. */
  protected readonly qrMark = computed(() => {
    const content = this.v().utm_content.trim().toLowerCase();
    return parseContent(content)?.qr ?? content === 'qr';
  });

  protected contentFor(format: ContentFormat): string {
    return contentValue(format, this.influencer() ? this.platform() : null, this.qrMark());
  }

  /** «Для QR-кода»: ставит или снимает _qr у выбранного формата; формата нет — ставит просто qr. */
  protected toggleQr(): void {
    const raw = this.form.controls.utm_content.value.trim();
    const parts = parseContent(raw);
    if (parts) this.setTag('utm_content', buildContent({ ...parts, qr: !parts.qr }));
    else if (!raw) this.setTag('utm_content', 'qr');
    else if (raw === 'qr') this.setTag('utm_content', '');
    else this.setTag('utm_content', raw.endsWith('_qr') ? raw.slice(0, -3) : raw + '_qr');
  }

  /** Другая площадка у блогера: тот же формат с той же датой переносим, если он там есть, иначе контент сбрасываем. */
  protected setPlatform(prefix: string): void {
    this.platform.set(prefix);
    const parts = parseContent(this.form.controls.utm_content.value);
    if (!parts || !this.influencer()) return;
    const there = formatsFor(prefix).some((f) => f.prefix === parts.format);
    this.setTag('utm_content', there ? buildContent({ ...parts, platform: prefix }) : '');
  }

  /** Контент для названия: «Instagram, пост 19.12», «описание канала», «… · QR»; не по схеме — как есть. */
  private contentLabel(content: string): string {
    const p = parseContent(content);
    if (!p) return content === 'qr' ? 'QR' : content;
    const list = p.platform ? formatsFor(p.platform) : this.formats();
    const label = (list.find((f) => f.prefix === p.format) ?? contentFormats().find((f) => f.prefix === p.format)!).label.toLowerCase();
    const what = p.date ? `${label} ${p.date.dd}.${p.date.mm}` : label;
    const where = PLATFORMS.find((x) => x.prefix === p.platform)?.label;
    return (where ? `${where}, ${what}` : what) + (p.qr ? ' · QR' : '');
  }

  /** Занятые идентификаторы — по всем ссылкам, без фильтров списка. */
  private readonly allLinks = rxResource({ stream: () => this.links.list({ q: '', source: null, status: null }) });
  private readonly takenSlugs = computed(() => new Set(this.allLinks.hasValue() ? this.allLinks.value().items.map((l) => l.slug) : []));

  /** Идентификатор по меткам: источник-[площадка-]формат-[qr-]ДДММ (mari-post-1912, volk-inst-reels-qr-1912, tg-bio); пусто — без источника. */
  private autoSlugFor(): string {
    const v = this.form.getRawValue();
    const source = v.utm_source.trim().toLowerCase();
    const base = linkPresets().find((p) => p.source === source)?.slug ?? slugify(source);
    if (!base) return '';
    const p = parseContent(v.utm_content);
    const qrOnly = v.utm_content.trim().toLowerCase() === 'qr';
    const tail = p ? [isInfluencer(v.utm_medium) ? p.platform : null, p.format, p.qr ? 'qr' : null, p.date ? p.date.dd + p.date.mm : null] : qrOnly ? ['qr'] : [];
    const rest = tail.filter(Boolean).join('-');
    // место под «-2», «-3»… на случай повтора
    const slug = [base.slice(0, Math.max(4, 29 - (rest ? rest.length + 1 : 0))).replace(/-+$/, ''), rest].filter(Boolean).join('-');
    return this.freeSlug(slug.slice(0, 29).replace(/-+$/, ''));
  }

  /** Сгенерировать: читаемый по меткам, если он не стоит уже, иначе — случайный из 6 символов (его больше не меняем сами). */
  protected generateSlug(): void {
    const readable = this.autoSlugFor();
    const random = () => Array.from(crypto.getRandomValues(new Uint32Array(6)), (n) => SLUG_ALPHABET[n % SLUG_ALPHABET.length]).join('');
    const auto = readable && readable !== this.form.controls.slug.value;
    const slug = auto ? readable : random();
    this.form.controls.slug.setValue(slug);
    this.autoSlug.adopt(auto ? slug : null);
    this.serverErrors.update(({ slug: _, ...rest }) => rest);
  }

  /** Свободный среди всех ссылок; занят — с номером (mari-post-1912-2). */
  private freeSlug(base: string): string {
    const taken = this.takenSlugs();
    for (let i = 1; ; i++) {
      const slug = i === 1 ? base : `${base}-${i}`;
      if (!taken.has(slug)) return slug;
    }
  }

  /** Название по странице и меткам: «Страница · Источник · Площадка, формат ДД.ММ». */
  private autoNameFor(withContent = true): string {
    const v = this.form.getRawValue();
    const t = this.target();
    const path = v.page === CUSTOM ? ('path' in t ? t.path.split(/[?#]/)[0] : '') : v.page;
    const page = SITE_PAGES.find((p) => p.path === path)?.label ?? (v.page === CUSTOM ? 'Своя страница' : v.page);
    const source = linkPresets().find((p) => p.source === v.utm_source.trim())?.label ?? v.utm_source.trim();
    const content = withContent ? this.contentLabel(v.utm_content.trim()) : '';
    return [page, source, content].filter(Boolean).join(' · ');
  }

  private suggestAuto(): void {
    this.autoName.offer(() => this.autoNameFor());
    if (!this.editing()) this.autoSlug.offer(() => this.autoSlugFor());
  }

  /**
   * Канал стал блогерским — контенту нужна приставка площадки (tg_post_…), перестал — снимаем.
   * Сменилась площадка источника, а такого формата там нет (статья в Telegram) — контент сбрасываем.
   */
  private syncContentPlatform(): void {
    if (this.filling) return;
    const influencer = isInfluencer(this.form.controls.utm_medium.value);
    const key = this.formatsKey();
    if (influencer === this.wasInfluencer && key === this.lastFormatsKey) return;
    this.wasInfluencer = influencer;
    this.lastFormatsKey = key;
    const parts = parseContent(this.form.controls.utm_content.value);
    if (!parts) return;
    const there = this.formats().some((f) => f.prefix === parts.format);
    const next = there ? buildContent({ ...parts, platform: influencer ? this.platform() : null }) : '';
    if (next !== this.form.controls.utm_content.value) this.form.controls.utm_content.setValue(next);
  }

  protected error(field: string): string | null {
    const server = this.serverErrors()[field];
    if (server) return (field.startsWith('utm_') ? ERRORS['utm'] : ERRORS[field])?.[server] ?? 'Проверьте поле';
    if (!this.submitted()) return null;
    const v = this.v();
    if (field === 'target') {
      const t = this.target();
      return 'error' in t ? ERRORS['target'][t.error] : null;
    }
    if (field === 'name' && !v.name.trim()) return ERRORS['name']['required'];
    if (field === 'slug' && !this.editing() && v.slug.trim() && !SLUG.test(v.slug.trim().toLowerCase())) return ERRORS['slug']['invalid'];
    if (REQUIRED.includes(field as UtmKey) && !v[field as UtmKey].trim()) return ERRORS['utm']['required'];
    return null;
  }

  private fields(): ShortLinkFields {
    const v = this.v();
    const t = this.target();
    const text = (s: string) => s.trim() || null;
    return {
      name: v.name.trim(),
      target: 'path' in t ? t.path : v.url.trim(),
      utm_source: v.utm_source.trim(),
      utm_medium: v.utm_medium.trim(),
      utm_campaign: v.utm_campaign.trim(),
      utm_content: text(v.utm_content),
      utm_term: text(v.utm_term),
      slug: v.slug.trim().toLowerCase(),
    };
  }

  save(): void {
    if (this.saving()) return;
    this.submitted.set(true);
    this.serverErrors.set({});
    this.failed.set(null);
    this.notice.set(null);
    if (['target', 'name', 'slug', ...REQUIRED].some((f) => this.error(f))) return;

    const editing = this.editing();
    const { slug, ...rest } = this.fields();
    const request = editing ? this.links.update(editing.id, rest) : this.links.create(slug ? { ...rest, slug } : rest);
    this.saving.set(true);
    request.subscribe({
      next: (link) => {
        this.saving.set(false);
        this.edit(link, false);
        this.notice.set(editing ? 'Изменения сохранены. Опубликованная короткая ссылка ведёт по-новому.' : 'Ссылка создана — копируйте и публикуйте.');
        this.list.reload();
        if (!editing) this.allLinks.reload();
      },
      error: (e: HttpErrorResponse) => {
        this.saving.set(false);
        const body = e.error as ApiError | null;
        if (e.status === 422 && body?.fields) this.serverErrors.set(body.fields);
        else this.failed.set(e.status === 404 ? 'Ссылка не найдена.' : 'Не сохранилось. Данные остались в форме — попробуйте ещё раз.');
      },
    });
  }

  /** «Изменить» из списка или после сохранения. */
  protected edit(link: ShortLink, fromList = true): void {
    if (fromList) this.openModal();
    this.editing.set(link);
    this.autoName.adopt(null);
    this.fill(link);
    this.form.patchValue({ slug: link.slug });
    // своё название не трогаем; собранное автоматически (в том числе по-старому «Страница · Источник») — обновляется
    this.autoName.adopt([this.autoNameFor(), this.autoNameFor(false)].includes(link.name) ? link.name : null);
    this.form.markAsPristine();
    this.resetMessages();
  }

  /** «Дублировать»: те же назначение и метки, новый идентификатор. */
  protected duplicate(link: ShortLink): void {
    this.openModal();
    this.editing.set(null);
    this.autoName.adopt(null);
    this.fill(link);
    this.autoSlug.reset();
    this.form.patchValue({ name: `${link.name} (копия)`, slug: '' });
    this.autoName.adopt(null);
    this.resetMessages();
    this.notice.set('Копия: короткий идентификатор подобран новый — при желании поменяйте.');
  }

  /** Окно «QR-код» для сохранённой ссылки; null — закрыто. */
  protected readonly qrLink = signal<ShortLink | null>(null);

  protected openQr(link: ShortLink): void {
    this.qrLink.set(link);
  }

  /** Из окна QR: копия ссылки с отметкой _qr — название и идентификатор соберутся заново (…-qr-1912). */
  protected makeQrLink(link: ShortLink): void {
    this.duplicate(link);
    this.autoName.reset();
    this.form.controls.name.setValue('');
    if (!this.qrMark()) this.toggleQr();
    this.notice.set('Копия для QR: проверьте метки и нажмите «Создать ссылку» — потом скачайте код.');
  }

  private openModal(): void {
    if (this.modal()) return;
    const value = this.form.getRawValue();
    const blank = !this.editing() && !value.name.trim() && !value.utm_source.trim() && !value.utm_medium.trim() && !value.utm_campaign.trim()
      && !value.utm_content.trim() && !value.utm_term.trim() && !value.url.trim() && value.page === '/';
    this.draft = this.editing() || blank ? null : { value, platform: this.platform() };
    this.modal.set(true);
  }

  /** ✕, Esc или клик по фону: несохранённые правки — только после подтверждения. */
  protected closeEdit(): void {
    if (this.modal() && this.editing() && this.dirty() && !confirm('Закрыть без сохранения? Правки пропадут.')) {
      const dialog = this.editDialog()?.nativeElement;
      if (dialog && !dialog.open) dialog.showModal(); // Esc уже закрыл окно — открываем обратно
      return;
    }
    this.editDialog()?.nativeElement.close();
    this.modal.set(false);
    this.reset();
    const draft = this.draft;
    this.draft = null;
    if (!draft) return;
    this.platform.set(draft.platform);
    this.filling = true;
    this.form.setValue(draft.value);
    this.filling = false;
    this.wasInfluencer = isInfluencer(draft.value.utm_medium);
    this.lastFormatsKey = this.formatsKey();
    this.autoName.adopt(draft.value.name === this.autoNameFor() ? draft.value.name : null);
    this.autoSlug.adopt(draft.value.slug === this.autoSlugFor() ? draft.value.slug : null);
  }

  protected editBackdrop(event: MouseEvent): void {
    if (event.target === this.editDialog()?.nativeElement) this.closeEdit();
  }

  protected reset(): void {
    this.editing.set(null);
    this.autoName.reset();
    this.autoSlug.reset();
    this.form.reset({ page: '/', url: '', name: '', slug: '', utm_source: '', utm_medium: '', utm_campaign: '', utm_content: '', utm_term: '' });
    this.resetMessages();
  }

  private fill(link: ShortLink): void {
    const known = SITE_PAGES.some((p) => p.path === link.target);
    const prefix = parseContent(link.utm_content ?? '')?.platform;
    if (prefix) this.platform.set(prefix);
    this.filling = true;
    this.form.patchValue({
      page: known ? link.target : CUSTOM,
      url: known ? '' : SITE_ORIGIN + link.target,
      name: link.name,
      utm_source: link.utm_source,
      utm_medium: link.utm_medium,
      utm_campaign: link.utm_campaign,
      utm_content: link.utm_content ?? '',
      utm_term: link.utm_term ?? '',
    });
    this.filling = false;
    // метки открытой ссылки берём как есть, даже не по нынешней схеме
    this.wasInfluencer = isInfluencer(link.utm_medium);
    this.lastFormatsKey = this.formatsKey();
  }

  private resetMessages(): void {
    this.submitted.set(false);
    this.serverErrors.set({});
    this.failed.set(null);
    this.notice.set(null);
  }

  /** Метки из вставленного адреса переносим в поля — в самом адресе их быть не должно. */
  protected pasted(): void {
    queueMicrotask(() => {
      const raw = this.form.controls.url.value.trim();
      let url: URL;
      try {
        url = new URL(raw.startsWith('/') ? SITE_ORIGIN + raw : /^https?:/i.test(raw) ? raw : 'https://' + raw);
      } catch {
        return;
      }
      const tags: Partial<Record<UtmKey, string>> = {};
      for (const key of UTM_KEYS) {
        const value = url.searchParams.get(key);
        if (value !== null) tags[key] = value;
        url.searchParams.delete(key);
      }
      if (!Object.keys(tags).length) return;
      this.form.patchValue({ ...tags, url: url.toString() });
    });
  }

  // ── Копирование и список ───────────────────────────────────────────────
  protected copy(text: string | null, what: string): void {
    if (!text) return;
    const done = () => {
      this.copied.set(what);
      setTimeout(() => this.copied() === what && this.copied.set(null), 1800);
    };
    navigator.clipboard?.writeText(text).then(done, () => this.copyFallback(text) && done()) ?? (this.copyFallback(text) && done());
  }

  private copyFallback(text: string): boolean {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.cssText = 'position:fixed;opacity:0';
    document.body.append(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  }

  protected toggleActive(link: ShortLink): void {
    this.links.update(link.id, { active: !link.active }).subscribe({
      next: (updated) => {
        if (this.editing()?.id === updated.id) this.editing.set(updated);
        this.list.reload();
      },
      error: () => this.failed.set('Не получилось переключить ссылку. Попробуйте ещё раз.'),
    });
  }

  protected setStatus(status: LinkFilter['status']): void {
    this.filter.update((f) => ({ ...f, status }));
  }

  protected setSource(source: string): void {
    this.filter.update((f) => ({ ...f, source: source || null }));
  }

  protected pageLabel(target: string): string {
    return SITE_PAGES.find((p) => p.path === target)?.label ?? target;
  }
}
