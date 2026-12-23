import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, effect, inject, input, linkedSignal, output, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { LinksService } from '../../core/links.service';
import { ClickCount, ClickStats as Stats, ClickStep, RecentClick } from '../../core/models';
import { MskPipe } from '../../core/msk';

type Period = 'today' | '7' | '30' | '90' | 'all';

const PERIOD_KEY = 'jr-admin-clicks-period';
const PERIODS: { value: Period; label: string; days: number | null }[] = [
  { value: 'today', label: 'Сегодня', days: 1 },
  { value: '7', label: '7 дней', days: 7 },
  { value: '30', label: '30 дней', days: 30 },
  { value: '90', label: '90 дней', days: 90 },
  { value: 'all', label: 'Всё время', days: null },
];
const STEPS: { value: ClickStep; label: string }[] = [
  { value: 'hour', label: 'По часам' },
  { value: 'day', label: 'По дням' },
  { value: 'week', label: 'По неделям' },
];
/** Как в API (ClickStats::MAX_DAYS): часы — до 7 дней, дни — до 400. */
const MAX_DAYS: Partial<Record<ClickStep, number>> = { hour: 7, day: 400 };

const DEVICES: Record<string, string> = { mobile: 'Телефон', tablet: 'Планшет', desktop: 'Компьютер' };
const SYSTEMS: Record<string, string> = { ios: 'iOS', android: 'Android', windows: 'Windows', macos: 'macOS', linux: 'Linux' };
const SOURCES: Record<string, string> = {
  instagram: 'Instagram', threads: 'Threads', facebook: 'Facebook', tiktok: 'TikTok', telegram: 'Telegram', vk: 'VK',
  linkedin: 'LinkedIn', pinterest: 'Pinterest', youtube: 'YouTube', hh: 'hh.ru', habr: 'Хабр', yandex: 'Яндекс', google: 'Google',
  'julierez.ru': 'Сайт julierez.ru',
};

const UTC = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('ru-RU', { timeZone: 'UTC', ...o });
const F = {
  day: UTC({ day: 'numeric', month: 'short' }),
  dayLong: UTC({ day: 'numeric', month: 'long' }),
  weekday: UTC({ weekday: 'short' }),
};
const MSK_TODAY = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Moscow', year: 'numeric', month: '2-digit', day: '2-digit' });

/** «2026-12-20» / «2026-12-20T14:00» (московское время из API) → Date в UTC с теми же цифрами — для форматирования. */
const asDate = (at: string) => new Date(at.length === 10 ? `${at}T00:00:00Z` : `${at}:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);
const shortDay = (d: Date) => F.day.format(d).replace('.', '');
const daysBetween = (from: string, to: string) => Math.round((asDate(to).getTime() - asDate(from).getTime()) / 86_400_000) + 1;
const plural = (n: number, one: string, few: string, many: string) => {
  const t = n % 100, u = n % 10;
  return t > 10 && t < 20 ? many : u === 1 ? one : u >= 2 && u <= 4 ? few : many;
};

interface Bar { key: string | null; label: string; clicks: number; share: number; width: number }

/**
 * Графики кликов (макет «Статистика кликов» в Figma «Админка Сайт»): по одной ссылке — в окне «Клики»,
 * по всем — во вкладке «Статистика». Период и шаг как в Метрике; время московское.
 */
@Component({
  selector: 'app-click-stats',
  imports: [NgTemplateOutlet, MskPipe],
  templateUrl: './click-stats.html',
})
export class ClickStats {
  private readonly links = inject(LinksService);
  /** null — все ссылки. */
  readonly link = input<number | null>(null);
  /** Строка в блоке «Ссылки» (только для всех ссылок). */
  readonly openLink = output<number>();

  protected readonly periods = PERIODS;
  protected readonly steps = STEPS;
  protected readonly period = signal<Period>(readPeriod());
  /** null — шаг по длине периода (решает API). */
  protected readonly step = signal<ClickStep | null>(null);

  protected readonly stats = rxResource({
    params: () => ({ link: this.link(), period: this.period(), step: this.step() }),
    stream: ({ params }) => {
      const today = MSK_TODAY.format(new Date());
      const days = PERIODS.find((p) => p.value === params.period)!.days;
      const from = days === null ? 'all' : iso(new Date(asDate(today).getTime() - (days - 1) * 86_400_000));
      return this.links.clicks({ link: params.link ?? undefined, from, to: today, step: params.step ?? undefined });
    },
  });
  private readonly last = computed<Stats | null>(() => (this.stats.hasValue() ? this.stats.value() : null));
  /** Пока грузится новый период, показываем прежние данные (без мигания). */
  private kept: Stats | null = null;
  protected readonly data = computed(() => {
    const value = this.last();
    if (value) this.kept = value;
    return value ?? this.kept;
  });
  protected readonly days = computed(() => {
    const d = this.data();
    return d ? daysBetween(d.from, d.to) : (PERIODS.find((p) => p.value === this.period())!.days ?? 0);
  });

  constructor() {
    effect(() => localStorage.setItem(PERIOD_KEY, this.period()));
  }

  protected setPeriod(period: Period): void {
    this.period.set(period);
    const step = this.step();
    const days = PERIODS.find((p) => p.value === period)!.days;
    if (step && MAX_DAYS[step] && (days === null || days > MAX_DAYS[step]!)) this.step.set(null);
    this.hover.set(null);
  }

  protected setStep(step: ClickStep): void {
    this.step.set(step);
    this.hover.set(null);
  }

  protected stepOff(step: ClickStep): boolean {
    const max = MAX_DAYS[step];
    if (!max) return false;
    const days = PERIODS.find((p) => p.value === this.period())!.days;
    return (days ?? this.days()) > max;
  }

  // ── Цифры ──────────────────────────────────────────────────────────────
  protected readonly average = computed(() => {
    const d = this.data();
    if (!d || !d.total) return '0';
    return (d.total / this.days()).toLocaleString('ru-RU', { maximumFractionDigits: 1 });
  });
  protected readonly peak = computed(() => {
    const d = this.data();
    if (!d || !d.total) return null;
    const best = d.series.reduce((a, b) => (b.clicks > a.clicks ? b : a));
    return { clicks: best.clicks, label: this.peakLabel(best.at, d.step) };
  });
  protected readonly untracked = computed(() => {
    const n = this.data()?.untracked ?? 0;
    return n ? `Ещё ${n} ${plural(n, 'клик был', 'клика были', 'кликов были')} до 20 декабря: тогда время клика не сохранялось, на графике их нет.` : '';
  });

  // ── График ─────────────────────────────────────────────────────────────
  protected readonly chart = computed(() => {
    const d = this.data();
    if (!d) return null;
    const values = d.series.map((p) => p.clicks);
    const n = values.length;
    const max = Math.max(...values, 0);
    const tick = niceStep(max);
    // запас сверху: пик не упирается в край, подсказке есть место
    const top = Math.max(tick * (Math.floor(max / tick) + 1), tick * 4);
    const x = (i: number) => (n === 1 ? 50 : (i / (n - 1)) * 100);
    const y = (v: number) => 100 - (v / top) * 100;
    const line = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(3)},${y(v).toFixed(3)}`).join(' ');
    // Подписи оси: часы одного дня — каждые 3 часа; часы за несколько дней — только полночь (дата); дни и недели — до 7 подписей
    const days = Math.ceil(n / 24);
    const every = d.step === 'hour' ? (n <= 24 ? 3 : 24 * Math.ceil(days / 7)) : Math.max(1, Math.ceil(n / 7));
    return {
      line: n === 1 ? `M0,${y(values[0])} L100,${y(values[0])}` : line,
      area: n === 1 ? `M0,100 L0,${y(values[0])} L100,${y(values[0])} L100,100 Z` : `${line} L100,100 L0,100 Z`,
      ticks: Array.from({ length: top / tick + 1 }, (_, i) => ({ value: i * tick, y: y(i * tick) })),
      labels: d.series.flatMap((p, i) => (i % every === 0 ? [{ x: x(i), text: this.axisLabel(p.at, d.step, n <= 24) }] : [])),
      points: d.series.map((p, i) => ({ x: x(i), y: y(p.clicks), clicks: p.clicks, at: p.at })),
    };
  });
  protected readonly hover = signal<number | null>(null);
  protected readonly hovered = computed(() => {
    const i = this.hover();
    const c = this.chart();
    const d = this.data();
    if (i === null || !c || !d || !c.points[i]) return null;
    const p = c.points[i];
    return { ...p, label: this.tipLabel(p.at, d.step), right: p.x > 70 };
  });

  protected pointer(event: PointerEvent): void {
    const c = this.chart();
    if (!c) return;
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const share = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
    this.hover.set(Math.round(share * (c.points.length - 1)));
  }

  /** Палец отпустили — подсказка остаётся (на телефоне её иначе не прочитать); мышь ушла — прячем. */
  protected leave(event: PointerEvent): void {
    if (event.pointerType === 'mouse') this.hover.set(null);
  }

  protected key(event: KeyboardEvent): void {
    const c = this.chart();
    if (!c) return;
    const last = c.points.length - 1;
    const i = this.hover();
    const next = event.key === 'ArrowRight' ? Math.min(last, (i ?? -1) + 1)
      : event.key === 'ArrowLeft' ? Math.max(0, (i ?? last + 1) - 1)
      : event.key === 'Home' ? 0 : event.key === 'End' ? last : null;
    if (next === null) return;
    event.preventDefault();
    this.hover.set(next);
  }

  // ── Разбивки ───────────────────────────────────────────────────────────
  protected readonly devices = computed(() => this.bars(this.data()?.devices, DEVICES));
  protected readonly systems = computed(() => this.bars(this.data()?.os, SYSTEMS));
  protected readonly sources = computed(() => this.bars(this.data()?.sources, SOURCES));
  protected readonly unknownSource = computed(() => this.sources().some((b) => b.key === null));
  // ── Время суток ────────────────────────────────────────────────────────
  protected readonly hours = computed(() => {
    const hours = this.data()?.hours ?? [];
    const max = Math.max(...hours, 0);
    return {
      max,
      bars: hours.map((clicks, h) => ({
        h, clicks, height: max ? Math.max((100 * clicks) / max, clicks ? 4 : 0) : 0,
        label: `${hourRange(h)}: ${this.linksWord(clicks)}`,
      })),
      peak: max ? hourRange(hours.indexOf(max)) : null,
    };
  });

  // ── Последние клики ────────────────────────────────────────────────────
  /** Первые 20 приходят со статистикой; «Показать ещё» дописывает следующие. */
  protected readonly recent = linkedSignal<RecentClick[]>(() => this.data()?.recent ?? []);
  protected readonly recentMore = linkedSignal(() => (this.data()?.recent.length ?? 0) >= RECENT_PAGE);
  protected readonly recentLoading = signal(false);

  protected moreRecent(): void {
    const d = this.data();
    const last = this.recent().at(-1);
    if (!d || !last || this.recentLoading()) return;
    this.recentLoading.set(true);
    this.links.recentClicks({ link: this.link() ?? undefined, from: d.from, to: d.to, before: last.id }).subscribe({
      next: ({ items }) => {
        this.recent.update((list) => [...list, ...items]);
        this.recentMore.set(items.length >= RECENT_PAGE);
        this.recentLoading.set(false);
      },
      error: () => this.recentLoading.set(false),
    });
  }

  protected clickWhat(c: RecentClick): string {
    const device = DEVICES[c.device] ?? c.device;
    const os = c.os ? SYSTEMS[c.os] ?? c.os : null;
    return os ? `${device} · ${os}` : device;
  }

  protected clickSource(c: RecentClick): string {
    return c.source === null ? 'Не определено' : (SOURCES[c.source] ?? c.source);
  }

  protected readonly topLinks = computed(() => {
    const d = this.data();
    const list = d?.links ?? [];
    const max = Math.max(...list.map((l) => l.clicks), 1);
    return list.map((l) => ({ ...l, share: d!.total ? Math.round((100 * l.clicks) / d!.total) : 0, width: (100 * l.clicks) / max }));
  });

  private bars(list: ClickCount[] | undefined, names: Record<string, string>): Bar[] {
    if (!list?.length) return [];
    const total = list.reduce((s, b) => s + b.clicks, 0);
    const max = Math.max(...list.map((b) => b.clicks));
    // «Не определено» — всегда последней строкой
    const sorted = [...list.filter((b) => b.key !== null), ...list.filter((b) => b.key === null)];
    return sorted.map((b) => ({
      key: b.key,
      label: b.key === null ? 'Не определено' : (names[b.key] ?? b.key),
      clicks: b.clicks,
      share: Math.round((100 * b.clicks) / total),
      width: (100 * b.clicks) / max,
    }));
  }

  // ── Подписи ────────────────────────────────────────────────────────────
  private axisLabel(at: string, step: ClickStep, oneDay: boolean): string {
    return step === 'hour' && oneDay ? at.slice(11) : shortDay(asDate(at));
  }

  /** Подпись строки в таблице для экранного диктора — как в подсказке. */
  protected rowLabel(at: string): string {
    return this.tipLabel(at, this.data()?.step ?? 'day');
  }

  private tipLabel(at: string, step: ClickStep): string {
    const d = asDate(at);
    const day = `${F.dayLong.format(d)}, ${F.weekday.format(d)}`;
    if (step === 'hour') return `${F.dayLong.format(d)}, ${at.slice(11)}–${String((+at.slice(11, 13) + 1) % 24).padStart(2, '0')}:00`;
    if (step === 'week') return `неделя с ${F.dayLong.format(d)}`;
    return day;
  }

  private peakLabel(at: string, step: ClickStep): string {
    const d = asDate(at);
    if (step === 'hour') return `${shortDay(d)}, ${at.slice(11)}`;
    if (step === 'week') return `неделя с ${shortDay(d)}`;
    return F.dayLong.format(d);
  }

  protected linksWord(n: number): string {
    return `${n} ${plural(n, 'клик', 'клика', 'кликов')}`;
  }
}

/** Как в API (ClickStats::RECENT). */
const RECENT_PAGE = 20;

/** 19 → «19:00–20:00» */
function hourRange(h: number): string {
  return `${String(h).padStart(2, '0')}:00–${String((h + 1) % 24).padStart(2, '0')}:00`;
}

/** Шаг делений оси: 1, 2, 5, 10, 20, 50… — чтобы вышло 4–6 делений. */
function niceStep(max: number): number {
  if (max <= 4) return 1;
  const raw = max / 5;
  const pow = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].map((m) => m * pow).find((s) => s >= raw)!;
}

function readPeriod(): Period {
  const stored = localStorage.getItem(PERIOD_KEY);
  return PERIODS.some((p) => p.value === stored) ? (stored as Period) : '30';
}
