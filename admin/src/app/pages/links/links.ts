import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { rxResource, takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { debounceTime, distinctUntilChanged, startWith } from 'rxjs';
import { LinkFilter, LinksService } from '../../core/links.service';
import { ApiError, ShortLink, ShortLinkFields } from '../../core/models';
import { MskPipe } from '../../core/msk';
import { LINK_PRESETS, SITE_ORIGIN, SITE_PAGES, UTM_HINTS } from '../../core/site';
import { Hint } from '../../shared/hint';

const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'] as const;
type UtmKey = (typeof UTM_KEYS)[number];
const REQUIRED: UtmKey[] = ['utm_source', 'utm_medium', 'utm_campaign'];
const CUSTOM = 'custom';
const SLUG = /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/;
const SLUG_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

const ERRORS: Record<string, Record<string, string>> = {
  name: { required: 'Назовите ссылку — так её проще найти в списке', too_long: 'Не длиннее 120 символов' },
  target: {
    required: 'Выберите страницу или впишите адрес',
    foreign_host: 'Только страницы julierez.ru',
    utm_in_target: 'Уберите utm_* из адреса — метки задаются полями ниже',
    invalid: 'Не похоже на адрес страницы сайта',
    too_long: 'Слишком длинный адрес',
  },
  slug: { invalid: 'Латиница, цифры и дефис, до 32 символов', taken: 'Такая ссылка уже есть — придумайте другую', readonly: 'Идентификатор не меняется' },
  utm: { required: 'Обязательная метка', too_long: 'Не длиннее 100 символов', invalid: 'Недопустимые символы' },
};

/**
 * Раздел «UTM и ссылки»: генератор (сверху) и «Мои ссылки» (снизу).
 * Одна форма на создание и правку: «Изменить» и «Дублировать» в списке заполняют её строкой из списка.
 */
@Component({
  selector: 'app-links',
  imports: [ReactiveFormsModule, MskPipe, Hint],
  templateUrl: './links.html',
})
export class LinksPage {
  private readonly links = inject(LinksService);

  protected readonly pages = SITE_PAGES;
  protected readonly presets = LINK_PRESETS;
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
  private readonly v = computed(() => (this.value(), this.form.getRawValue()));

  /** Ссылка, которую правим; null — новая. */
  protected readonly editing = signal<ShortLink | null>(null);
  protected readonly saving = signal(false);
  protected readonly failed = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly copied = signal<string | null>(null);
  private readonly serverErrors = signal<Record<string, string>>({});
  private readonly submitted = signal(false);
  /** Название вписано руками — пресеты и выбор страницы его больше не трогают. */
  private nameTouched = false;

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
    return 'julierez.ru/r/' + (slug || '…');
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
  protected readonly statusTabs: { status: LinkFilter['status']; label: string }[] = [
    { status: null, label: 'Все' },
    { status: 'active', label: 'Активные' },
    { status: 'inactive', label: 'Выключенные' },
  ];

  constructor() {
    this.search.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe((q) => this.filter.update((f) => ({ ...f, q: q.trim() })));
    this.form.controls.name.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      if (this.form.controls.name.dirty) this.nameTouched = true;
    });
    this.form.controls.page.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.suggestName());
    this.form.controls.url.valueChanges.pipe(debounceTime(300), takeUntilDestroyed()).subscribe(() => this.suggestName());
  }

  // ── Генератор: действия ────────────────────────────────────────────────
  protected applyPreset(preset: (typeof LINK_PRESETS)[number]): void {
    this.form.patchValue({ utm_source: preset.source, utm_medium: preset.medium });
    if (!this.editing() && !this.form.controls.slug.value.trim()) this.form.patchValue({ slug: this.freeSlug(preset.slug) });
    this.suggestName();
  }

  protected isPreset(preset: (typeof LINK_PRESETS)[number]): boolean {
    const v = this.v();
    return v.utm_source === preset.source && v.utm_medium === preset.medium;
  }

  /** Идентификатор по источнику (tg, tg-2…), а если источник свой — случайный из 6 символов. */
  protected generateSlug(): void {
    const preset = LINK_PRESETS.find((p) => p.source === this.form.controls.utm_source.value.trim().toLowerCase());
    const random = () => Array.from(crypto.getRandomValues(new Uint32Array(6)), (n) => SLUG_ALPHABET[n % SLUG_ALPHABET.length]).join('');
    let slug = preset ? this.freeSlug(preset.slug) : random();
    if (preset && slug === this.form.controls.slug.value) slug = random();
    this.form.patchValue({ slug });
    this.serverErrors.update(({ slug: _, ...rest }) => rest);
  }

  /** Свободный по загруженному списку; если список отфильтрован и занятый не виден — ответит сервер («taken»). */
  private freeSlug(base: string): string {
    const taken = new Set(this.list.hasValue() ? this.list.value().items.map((l) => l.slug) : []);
    for (let i = 1; ; i++) {
      const slug = i === 1 ? base : `${base}-${i}`;
      if (!taken.has(slug)) return slug;
    }
  }

  private suggestName(): void {
    if (this.nameTouched || this.editing()) return;
    const v = this.form.getRawValue();
    const t = this.target();
    const path = v.page === CUSTOM ? ('path' in t ? t.path.split(/[?#]/)[0] : '') : v.page;
    const page = SITE_PAGES.find((p) => p.path === path)?.label ?? (v.page === CUSTOM ? 'Своя страница' : v.page);
    const preset = LINK_PRESETS.find((p) => p.source === v.utm_source);
    const source = preset?.label ?? v.utm_source.trim();
    this.form.controls.name.setValue(source ? `${page} · ${source}` : page);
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
  protected edit(link: ShortLink, scroll = true): void {
    this.editing.set(link);
    this.nameTouched = true;
    this.fill(link);
    this.form.patchValue({ slug: link.slug });
    this.form.markAsPristine();
    this.resetMessages();
    if (scroll) window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /** «Дублировать»: те же назначение и метки, новый идентификатор. */
  protected duplicate(link: ShortLink): void {
    this.editing.set(null);
    this.fill(link);
    this.form.patchValue({ name: `${link.name} (копия)`, slug: '' });
    this.nameTouched = true;
    this.resetMessages();
    this.notice.set('Копия: задайте новый короткий идентификатор или оставьте пустым — подберём сами.');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  protected reset(): void {
    this.editing.set(null);
    this.nameTouched = false;
    this.form.reset({ page: '/', url: '', name: '', slug: '', utm_source: '', utm_medium: '', utm_campaign: '', utm_content: '', utm_term: '' });
    this.suggestName();
    this.resetMessages();
  }

  private fill(link: ShortLink): void {
    const known = SITE_PAGES.some((p) => p.path === link.target);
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
      this.suggestName();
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
