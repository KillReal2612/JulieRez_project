import { Component, computed, effect, inject, input, numberAttribute } from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { debounceTime, distinctUntilChanged } from 'rxjs';
import {
  SERVICE_LABELS, SOURCE_LABELS, STATUS_LABELS, STATUSES, duration, formLabel, initials, sourceLabel, statusClass, summaryLine,
} from '../../core/labels';
import { LeadsService } from '../../core/leads.service';
import { LeadStatus } from '../../core/models';
import { MskPipe } from '../../core/msk';

const TABS: { status: LeadStatus | null; label: string }[] = [
  { status: null, label: 'Все' },
  { status: 'new', label: 'Новые' },
  { status: 'in_progress', label: 'В работе' },
  { status: 'closed', label: 'Закрытые' },
];

@Component({
  selector: 'app-leads',
  imports: [RouterLink, ReactiveFormsModule, MskPipe],
  templateUrl: './leads.html',
})
export class LeadsPage {
  private readonly leads = inject(LeadsService);
  private readonly router = inject(Router);

  // Состояние — в адресе (?status=new&source=vk&q=…&page=2): «← Все заявки» возвращает к тому же списку
  readonly status = input<string>();
  readonly source = input<string>();
  readonly q = input<string>();
  readonly page = input(1, { transform: (v: unknown) => Math.max(1, numberAttribute(v, 1)) });

  protected readonly tabs = TABS;
  protected readonly services: Record<string, string> = SERVICE_LABELS;
  protected readonly statusLabels: Record<string, string> = STATUS_LABELS;
  protected readonly helpers = { duration, formLabel, initials, sourceLabel, statusClass, summaryLine };

  protected readonly filter = computed(() => ({
    status: (STATUSES as string[]).includes(this.status() ?? '') ? (this.status() as LeadStatus) : null,
    source: this.source() && this.source()! in SOURCE_LABELS ? this.source()! : null,
    q: (this.q() ?? '').trim(),
    page: this.page(),
  }));

  protected readonly list = rxResource({
    params: () => this.filter(),
    stream: ({ params }) => this.leads.list(params),
  });

  protected readonly csv = computed(() => this.leads.csvUrl(this.filter()));

  /** Счётчик вкладки: все заявки или по статусу. */
  protected count(status: LeadStatus | null): number | null {
    if (!this.list.hasValue()) return null;
    const counts = this.list.value().counts;
    return status ? counts[status] : Object.values(counts).reduce((a, b) => a + b, 0);
  }

  /** Источники, которые есть в базе, — в порядке подписей. */
  protected readonly sourceOptions = computed(() => {
    const present = this.list.hasValue() ? this.list.value().sources : {};
    return Object.keys(SOURCE_LABELS).filter((key) => present[key] || key === this.filter().source);
  });
  protected readonly sourceNames: Record<string, string> = SOURCE_LABELS;
  protected readonly Math = Math;

  protected readonly search = new FormControl('', { nonNullable: true });

  constructor() {
    effect(() => {
      this.filter();
      this.leads.lastListUrl = this.router.url;
    });
    effect(() => {
      const q = this.q() ?? '';
      if (q !== this.search.value) this.search.setValue(q, { emitEvent: false });
    });
    this.search.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe((q) => this.go({ q: q.trim() || null, page: null }, true));
  }

  setStatus(status: LeadStatus | null): void {
    this.go({ status, page: null });
  }

  setSource(source: string): void {
    this.go({ source: source || null, page: null });
  }

  setPage(page: number): void {
    this.go({ page: page > 1 ? page : null });
    window.scrollTo({ top: 0 });
  }

  private go(params: Record<string, string | number | null>, replaceUrl = false): void {
    void this.router.navigate([], { queryParams: params, queryParamsHandling: 'merge', replaceUrl });
  }
}
