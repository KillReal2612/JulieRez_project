import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, numberAttribute } from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTableModule } from '@angular/material/table';
import { Router, RouterLink } from '@angular/router';
import { debounceTime, distinctUntilChanged } from 'rxjs';
import { SERVICE_LABELS, STATUS_FILTER_LABELS, STATUS_LABELS, STATUSES } from '../../core/labels';
import { LeadsService } from '../../core/leads.service';
import { LeadStatus } from '../../core/models';

@Component({
  selector: 'app-leads',
  imports: [
    DatePipe, RouterLink, ReactiveFormsModule, MatTableModule, MatPaginatorModule, MatButtonToggleModule,
    MatFormFieldModule, MatInputModule, MatButtonModule, MatProgressBarModule,
  ],
  templateUrl: './leads.html',
  styleUrl: './leads.scss',
})
export class LeadsPage {
  private readonly leads = inject(LeadsService);
  private readonly router = inject(Router);

  // Состояние — в адресе (?status=new&q=…&page=2): «назад» из карточки возвращает тот же список
  readonly status = input<string>();
  readonly q = input<string>();
  readonly page = input(1, { transform: (v: unknown) => Math.max(1, numberAttribute(v, 1)) });

  protected readonly statuses = STATUSES;
  protected readonly statusLabels: Record<string, string> = STATUS_LABELS;
  protected readonly serviceLabels: Record<string, string> = SERVICE_LABELS;
  protected readonly filterLabels = STATUS_FILTER_LABELS;
  protected readonly columns = ['created_at', 'name', 'contact', 'service', 'message', 'status'];

  protected readonly filter = computed(() => ({
    status: (STATUSES as string[]).includes(this.status() ?? '') ? (this.status() as LeadStatus) : null,
    q: (this.q() ?? '').trim(),
    page: this.page(),
  }));

  protected readonly list = rxResource({
    params: () => this.filter(),
    stream: ({ params }) => this.leads.list(params),
  });

  protected readonly allCount = computed(() => {
    if (!this.list.hasValue()) return null;
    return Object.values(this.list.value().counts).reduce((a, b) => a + b, 0);
  });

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
      .pipe(debounceTime(350), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe((q) => this.go({ q: q.trim() || null, page: null }));
  }

  setStatus(status: LeadStatus | ''): void {
    this.go({ status: status || null, page: null });
  }

  setPage(e: PageEvent): void {
    this.go({ page: e.pageIndex > 0 ? e.pageIndex + 1 : null });
    window.scrollTo({ top: 0 });
  }

  open(id: number): void {
    void this.router.navigate(['/leads', id]);
  }

  private go(params: Record<string, string | number | null>): void {
    void this.router.navigate([], { queryParams: params, queryParamsHandling: 'merge', replaceUrl: 'q' in params });
  }
}
