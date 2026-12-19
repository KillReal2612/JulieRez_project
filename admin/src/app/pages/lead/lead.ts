import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, input, numberAttribute, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import {
  CHANNEL_LABELS, CTA_SOURCE_LABELS, DELETE_REASONS, FORM_LABELS, MANUAL, SERVICE_LABELS, STATUS_LABELS, STATUSES, WORK_LABELS,
  cases, contactHref, duration, formLabel, pageLabel, slidesOf, sourceFullLabel, sourceLabel, splitSource, statusClass, works,
} from '../../core/labels';
import { LeadsService } from '../../core/leads.service';
import { UtmPresetsService } from '../../core/presets.service';
import { JourneyStep, Lead, LeadStatus } from '../../core/models';
import { MskPipe } from '../../core/msk';
import { parseContent } from '../../core/site';
import { LeadForm } from './lead-form';

const NOTE_MAX = 5000;
const SITE = 'https://julierez.ru';

/** Шаг таймлайна «Путь до заявки» в том виде, как он нарисован в макете. */
interface Event {
  at: string;
  title: string;
  text: string;
  slides?: boolean[];
  percent?: number;
}

/** «из рекламы ВКонтакте», «из Яндекса», «с Авито». */
const FROM: Record<string, string> = {
  vk: 'ВКонтакте', telegram: 'Telegram', yandex: 'Яндекса', google: 'Google', avito: 'Авито', instagram: 'Instagram',
  hh: 'HeadHunter', dzen: 'Дзена', threads: 'Threads', tiktok: 'TikTok', youtube: 'YouTube', max: 'Max', pinterest: 'Pinterest',
};
const PAID = /^(cpc|ppc|cpm|cpa|cpv|paid|ads?|target|promo|smm_ads)/i;

interface OriginRow { label: string; value: string | null; href?: string }

@Component({
  selector: 'app-lead',
  imports: [ReactiveFormsModule, MskPipe, LeadForm],
  templateUrl: './lead.html',
})
export class LeadPage {
  private readonly leads = inject(LeadsService);
  // подписи источников из своих кнопок «UTM и ссылки»
  private readonly presetsLoaded = inject(UtmPresetsService).ensureLoaded();
  private readonly router = inject(Router);

  readonly id = input.required({ transform: (v: unknown) => numberAttribute(v, 0) });

  protected readonly statuses = STATUSES;
  protected readonly statusLabels: Record<string, string> = STATUS_LABELS;
  protected readonly site = SITE;
  protected readonly helpers = { statusClass, sourceLabel, pageLabel, duration, cases, works, slidesOf };

  protected readonly lead = rxResource({
    params: () => this.id(),
    stream: ({ params }) => this.leads.get(params),
  });
  protected readonly notFound = computed(() => (this.lead.error() as HttpErrorResponse | undefined)?.status === 404);

  protected readonly note = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(NOTE_MAX)] });
  protected readonly saving = signal(false);
  protected readonly addingNote = signal(false);
  protected readonly copied = signal(false);
  protected readonly actionError = signal<string | null>(null);
  /** Удаление: открыт ли блок подтверждения, причина, идёт ли запрос. */
  protected readonly confirmDelete = signal(false);
  protected readonly deleting = signal(false);
  protected readonly deleteError = signal<string | null>(null);
  protected readonly deleteReason = new FormControl('', { nonNullable: true, validators: [Validators.required] });
  protected readonly deleteReasons = Object.entries(DELETE_REASONS);
  /** Правка данных заявки: блок «Заявка» превращается в форму. */
  protected readonly editing = signal(false);
  protected readonly manual = computed(() => this.lead.hasValue() && this.lead.value().form['form_type'] === MANUAL);

  protected readonly contactLink = computed(() => (this.lead.hasValue() ? contactHref(this.lead.value().contact) : null));
  protected readonly service = computed(() => {
    const form = this.lead.hasValue() ? this.lead.value().form : {};
    const id = form['service_id'] as string | null, note = form['service_note'] as string | null;
    const label = id ? SERVICE_LABELS[id] ?? id : this.manual() ? 'Услуга не указана' : 'Заявка с сайта';
    return note ? `${label}: ${note}` : label;
  });

  /** «Откуда пришла заявка» — основные строки. */
  protected readonly origin = computed((): OriginRow[] => {
    if (!this.lead.hasValue()) return [];
    const l = this.lead.value();
    const f = l.form, a = l.attribution;
    const cta = (f['cta_text'] as string | null) ?? (f['cta_source'] ? CTA_SOURCE_LABELS[f['cta_source'] as string] : null);
    // «Откуда узнали» — со слов клиента; «Источник» — по меткам и переходу (или выбран вручную).
    const heard: OriginRow = { label: 'Откуда узнали', value: l.heard_from };
    if (this.manual()) {
      return [
        { label: 'Источник', value: sourceFullLabel(l.source_group) },
        heard,
        { label: 'Добавлена', value: 'Вручную, в админке' },
      ].filter((r) => r.value);
    }
    return [
      { label: 'Источник', value: sourceFullLabel(l.source_group) },
      heard,
      { label: 'Форма', value: f['form_type'] ? FORM_LABELS[f['form_type'] as string] ?? f['form_type'] : null },
      { label: 'Страница входа', value: a['landing_page'] ? pageLabel(a['landing_page']) : null },
      { label: 'Страница заявки', value: l.page ? pageLabel(l.page) : null },
      { label: 'Кнопка', value: cta, href: cta ? SITE + ((f['origin_page_path'] as string | null) ?? l.page) : undefined },
    ].filter((r) => r.value);
  });

  /** «Метки и идентификаторы» — сырые значения для разбора и офлайн-конверсий. */
  protected readonly tags = computed(() => {
    if (!this.lead.hasValue()) return [];
    const { form: f, attribution: a } = this.lead.value();
    return [
      ['utm_source', a['utm_source']], ['utm_medium', a['utm_medium']], ['utm_campaign', a['utm_campaign']],
      ['utm_content', a['utm_content']], ['utm_term', a['utm_term']], ['Переход с сайта', a['referrer']],
      ['ClientID', a['client_id']], ['CTA ID', f['cta_id']], ['Form ID', f['form_id']], ['Service ID', f['service_id']],
      ['Блок', f['section_id'] ? `${f['section_id']}${f['section_position'] ? ', позиция ' + f['section_position'] : ''}` : null],
    ].map(([label, value]) => ({ label: label as string, value: (value ?? '—') as string | number }));
  });

  protected readonly summary = computed(() => {
    const s = this.lead.hasValue() ? this.lead.value().journey_summary : null;
    if (!s) return null;
    const first = [s.cases ? cases(s.cases) : '', s.works ? works(s.works) : ''].filter(Boolean);
    const second = [
      s.slides_total ? slidesOf(s.slides_seen, s.slides_total) : '',
      s.videos ? `${s.videos_full} из ${s.videos} видео досмотрено` : '',
    ].filter(Boolean);
    return { duration: duration(s.duration), first, second };
  });

  protected readonly events = computed<Event[]>(() => {
    if (!this.lead.hasValue()) return [];
    const l = this.lead.value();
    if (!l.journey?.length) return [];
    // Прямой вход в работу (/practice/visual/sneakers): страница и сама работа — один шаг, оставляем работу
    const journey = l.journey.filter((step, i, all) =>
      !(step.type === 'page' && step.kind === 'portfolio' && i > 0 && all[i + 1]?.type === 'work' && all[i + 1].path === step.path));
    const steps = journey.map((step, i) => this.event(step, i === 0, l));
    const form = l.form['form_type'] ? formLabel(l.form['form_type'] as string) : 'Форма';
    steps.push({ at: l.created_at, title: `Заявка № ${l.id} получена`, text: `${form} · ${pageLabel(l.page)}` });
    return steps;
  });
  protected readonly hasSlides = computed(() => this.events().some((e) => e.slides));

  setStatus(value: string): void {
    if (!this.lead.hasValue() || this.saving()) return;
    const l = this.lead.value();
    this.saving.set(true);
    this.actionError.set(null);
    this.leads.update(l.id, { status: value as LeadStatus }).subscribe({
      next: (updated) => {
        this.saving.set(false);
        this.lead.set(updated);
      },
      error: () => {
        this.saving.set(false);
        this.lead.set({ ...l });
        this.actionError.set('Статус не сохранился. Попробуйте ещё раз.');
      },
    });
  }

  saved(lead: Lead): void {
    this.lead.set(lead);
    this.editing.set(false);
  }

  addNote(): void {
    if (!this.lead.hasValue() || this.addingNote()) return;
    const body = this.note.value.trim();
    if (!body || this.note.invalid) return;
    const l = this.lead.value();
    this.addingNote.set(true);
    this.actionError.set(null);
    this.leads.addNote(l.id, body).subscribe({
      next: (note) => {
        this.addingNote.set(false);
        this.note.reset('');
        this.lead.update((v) => (v ? { ...v, notes: [...v.notes, note] } : v));
      },
      error: () => {
        this.addingNote.set(false);
        this.actionError.set('Заметка не сохранилась. Текст остался в поле — попробуйте ещё раз.');
      },
    });
  }

  async copy(): Promise<void> {
    if (!this.lead.hasValue()) return;
    try {
      await navigator.clipboard.writeText(this.lead.value().contact);
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2000);
    } catch {
      const el = document.getElementById('contact');
      if (el) window.getSelection()?.selectAllChildren(el);
    }
  }

  remove(): void {
    if (!this.lead.hasValue() || this.deleting() || this.deleteReason.invalid) return;
    this.deleting.set(true);
    this.deleteError.set(null);
    this.leads.remove(this.lead.value().id, this.deleteReason.value).subscribe({
      next: () => this.back(),
      error: (e: HttpErrorResponse) => {
        this.deleting.set(false);
        if (e.status === 404) this.back();
        else this.deleteError.set('Заявка не удалилась. Попробуйте ещё раз.');
      },
    });
  }

  back(): void {
    void this.router.navigateByUrl(this.leads.lastListUrl);
  }

  private event(step: JourneyStep, first: boolean, lead: Lead): Event {
    const page = pageLabel(step.path, step.type === 'page' ? step.title : undefined);
    switch (step.type) {
      case 'page':
        return {
          at: step.at, title: page,
          text: first ? this.arrival(lead) : step.kind === 'case' ? 'Открыта страница кейса' : 'Открыта страница',
        };
      case 'work': {
        const slides = step.slides ? [...step.slides].map((c) => c === '1') : undefined;
        const seen = slides?.filter(Boolean).length ?? 0;
        return {
          at: step.at,
          title: [WORK_LABELS[step.kind ?? ''] ?? 'Работа', step.title].filter(Boolean).join(' · '),
          text: slides ? `${slidesOf(seen, slides.length)} · ${Math.floor((100 * seen) / slides.length)}%` : 'Открыта работа',
          slides,
        };
      }
      case 'video': {
        const percent = step.percent ?? 0;
        return {
          at: step.at, title: 'Видео' + (step.title ? ' · ' + step.title : ''),
          // досмотрено — с 75 %, как цель video_engaged в Метрике
          text: percent >= 100 ? 'до конца' : percent >= 75 ? `досмотрено, ${percent}%` : `просмотрено ${percent}%`, percent,
        };
      }
      case 'cta':
        return {
          at: step.at, title: page + (step.id ? ' · ' + (SERVICE_LABELS[step.id] ?? step.id) : ''),
          text: `Нажата кнопка «${step.title ?? 'Обсудить'}»`,
        };
      case 'service':
        return { at: step.at, title: page + ' · ' + (SERVICE_LABELS[step.id ?? ''] ?? step.id ?? 'формат'), text: 'Открыт формат работы' };
      case 'contact':
        return { at: step.at, title: page, text: 'Переход в ' + (CHANNEL_LABELS[step.kind ?? ''] ?? 'соцсеть') };
    }
  }

  /** Подпись первого шага: откуда человек пришёл. */
  private arrival(l: Lead): string {
    const a = l.attribution;
    if (!l.source_group) return 'Вход на сайт';
    const [group, detail] = splitSource(l.source_group);
    const name = detail ? sourceLabel(l.source_group) : '';
    const content = a['utm_content'] ?? '';
    const qr = parseContent(content)?.qr || content === 'qr' || a['utm_source'] === 'qr';
    const text = ((): string => {
      switch (group) {
        case 'direct': return 'Прямой заход';
        case 'job_chats': return detail ? `Переход из чата «${name}»` : 'Переход из чата вакансий';
        case 'influencer': return detail ? `Переход от блогера: ${name}` : 'Переход от блогера';
        case 'referral': return detail ? `Переход по рекомендации: ${name}` : 'Переход по рекомендации';
        case 'email': return 'Переход из письма';
        case 'offline': return 'Переход с офлайна';
        case 'other':
          if (a['utm_source']) return `Переход по метке «${a['utm_source']}»`;
          try { return 'Переход с ' + new URL(a['referrer'] ?? '').hostname; } catch { return 'Переход с другого сайта'; }
      }
      const from = FROM[group] ?? sourceLabel(group);
      const via = group === 'avito' ? 'с' : 'из';
      return PAID.test(a['utm_medium'] ?? '') ? `Переход из рекламы ${from}` : `Переход ${via} ${from}`;
    })();
    return qr ? `Скан QR-кода · ${text}` : text;
  }
}
