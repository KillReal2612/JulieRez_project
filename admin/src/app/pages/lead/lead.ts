import { TextFieldModule } from '@angular/cdk/text-field';
import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, input, numberAttribute, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { Router, RouterLink } from '@angular/router';
import {
  CTA_SOURCE_LABELS, FORM_TYPE_LABELS, SERVICE_LABELS, STATUS_LABELS, STATUSES, contactHref,
} from '../../core/labels';
import { LeadsService } from '../../core/leads.service';
import { Lead, LeadStatus } from '../../core/models';

interface Row { label: string; value: string | number | null | undefined }

const NOTE_MAX = 5000;

@Component({
  selector: 'app-lead',
  imports: [
    DatePipe, RouterLink, ReactiveFormsModule, MatButtonModule, MatButtonToggleModule, MatFormFieldModule,
    MatInputModule, MatProgressBarModule, MatSnackBarModule, TextFieldModule,
  ],
  templateUrl: './lead.html',
  styleUrl: './lead.scss',
})
export class LeadPage {
  private readonly leads = inject(LeadsService);
  private readonly snack = inject(MatSnackBar);
  private readonly router = inject(Router);

  readonly id = input.required({ transform: (v: unknown) => numberAttribute(v, 0) });

  protected readonly statuses = STATUSES;
  protected readonly statusLabels = STATUS_LABELS;
  protected readonly noteMax = NOTE_MAX;

  protected readonly lead = rxResource({
    params: () => this.id(),
    stream: ({ params }) => this.leads.get(params),
  });

  protected readonly status = new FormControl<LeadStatus>('new', { nonNullable: true });
  protected readonly note = new FormControl('', { nonNullable: true, validators: [Validators.maxLength(NOTE_MAX)] });
  protected readonly saving = signal(false);
  protected readonly notFound = computed(() => (this.lead.error() as HttpErrorResponse | undefined)?.status === 404);

  protected readonly contactLink = computed(() => {
    return this.lead.hasValue() ? contactHref(this.lead.value().contact) : null;
  });

  protected readonly formRows = computed<Row[]>(() => {
    if (!this.lead.hasValue()) return [];
    const f = this.lead.value().form;
    return [
      { label: 'Страница отправки', value: this.lead.value()!.page },
      { label: 'Услуга', value: f['service_id'] ? SERVICE_LABELS[f['service_id'] as string] ?? f['service_id'] : null },
      { label: 'Форма', value: f['form_type'] ? FORM_TYPE_LABELS[f['form_type'] as string] ?? f['form_type'] : null },
      { label: 'Кнопка', value: [f['cta_text'], f['cta_source'] ? CTA_SOURCE_LABELS[f['cta_source'] as string] ?? f['cta_source'] : null].filter(Boolean).join(' · ') || null },
      { label: 'Блок', value: f['section_id'] ? `${f['section_id']}${f['section_position'] ? `, позиция ${f['section_position']}` : ''}` : null },
      { label: 'ID кнопки', value: f['cta_id'] },
    ];
  });

  protected readonly attributionRows = computed<Row[]>(() => {
    if (!this.lead.hasValue()) return [];
    const a = this.lead.value().attribution;
    return [
      { label: 'Источник', value: a['source'] },
      { label: 'Первая страница визита', value: a['landing_page'] },
      { label: 'Переход с сайта', value: a['referrer'] },
      { label: 'utm_source', value: a['utm_source'] },
      { label: 'utm_medium', value: a['utm_medium'] },
      { label: 'utm_campaign', value: a['utm_campaign'] },
      { label: 'utm_content', value: a['utm_content'] },
      { label: 'utm_term', value: a['utm_term'] },
      { label: 'ClientID Метрики', value: a['client_id'] },
    ].filter((r) => r.value);
  });

  constructor() {
    // Карточка загрузилась или сохранилась — форма показывает сохранённые значения
    effect(() => {
      if (this.lead.hasValue()) this.reset(this.lead.value());
    });
  }

  protected dirty(): boolean {
    return this.status.dirty || this.note.dirty;
  }

  save(): void {
    if (!this.lead.hasValue() || this.saving() || this.note.invalid) return;
    const l = this.lead.value();
    const changes: { status?: LeadStatus; note?: string | null } = {};
    if (this.status.value !== l.status) changes.status = this.status.value;
    if (this.note.value.trim() !== (l.note ?? '')) changes.note = this.note.value.trim() || null;
    if (!Object.keys(changes).length) return this.reset(l);

    this.saving.set(true);
    this.leads.update(l.id, changes).subscribe({
      next: (updated) => {
        this.saving.set(false);
        this.lead.set(updated);
        this.snack.open('Сохранено', undefined, { duration: 2000 });
      },
      error: () => {
        this.saving.set(false);
        this.snack.open('Не удалось сохранить. Попробуйте ещё раз.', 'OK', { duration: 5000 });
      },
    });
  }

  cancel(): void {
    if (this.lead.hasValue()) this.reset(this.lead.value());
  }

  back(): void {
    void this.router.navigateByUrl(this.leads.lastListUrl);
  }

  private reset(l: Lead): void {
    this.status.reset(l.status);
    this.note.reset(l.note ?? '');
  }
}
