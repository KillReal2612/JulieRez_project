import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, input, OnInit, output, signal } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { SERVICE_LABELS, STATUS_LABELS, STATUSES, sourceMenu } from '../../core/labels';
import { LeadsService } from '../../core/leads.service';
import { UtmPresetsService } from '../../core/presets.service';
import { ApiError, Lead, LeadFields, LeadStatus } from '../../core/models';
import { mskInput } from '../../core/msk';

/** Ограничения — как у формы сайта и api LeadInput. */
const NAME_MAX = 80;
const CONTACT_MAX = 200;
const MESSAGE_MAX = 3000;
const HEARD_FROM_MAX = 200;
const SERVICE_NOTE_MAX = 200;
/** Услуга, у которой Юля вписывает, что за задача. */
const SINGLE = 'single';

const ERRORS: Record<string, Record<string, string>> = {
  name: { required: 'Укажите имя', too_long: `Не длиннее ${NAME_MAX} символов` },
  contact: { required: 'Укажите контакт', too_short: 'Не короче 3 символов', too_long: `Не длиннее ${CONTACT_MAX} символов` },
  message: { too_long: `Не длиннее ${MESSAGE_MAX} символов` },
  heard_from: { too_long: `Не длиннее ${HEARD_FROM_MAX} символов` },
  service_note: { too_long: `Не длиннее ${SERVICE_NOTE_MAX} символов` },
  created_at: { invalid: 'Дата не раньше 2020 года и не позже текущей минуты', readonly: 'Дату заявки с сайта менять нельзя' },
};

/**
 * Форма данных заявки: «Новая заявка» (lead не передан) и «Изменить» в карточке.
 * Сохраняет сама и отдаёт карточку из ответа API.
 */
@Component({
  selector: 'app-lead-form',
  imports: [ReactiveFormsModule],
  template: `
    <form class="form" [formGroup]="form" (submit)="$event.preventDefault(); save()" novalidate>
      <div class="two">
        <label>Имя
          <input formControlName="name" autocomplete="off" [attr.aria-invalid]="!!error('name')" />
          @if (error('name'); as e) { <span class="error">{{ e }}</span> }
        </label>
        <label>Контакт
          <input formControlName="contact" autocomplete="off" placeholder="Телефон, почта или @ник" [attr.aria-invalid]="!!error('contact')" />
          @if (error('contact'); as e) { <span class="error">{{ e }}</span> }
        </label>
      </div>
      <div class="two">
        <label>Услуга
          <select formControlName="service_id">
            <option value="">Не выбрана</option>
            @for (s of serviceKeys; track s) { <option [value]="s">{{ services[s] }}</option> }
          </select>
        </label>
        <label>Источник
          <select formControlName="source_group">
            <option value="">Нет данных</option>
            @for (g of sourceGroups(); track g.title) {
              <optgroup [label]="g.title">
                @for (o of g.items; track o.key) { <option [value]="o.key">{{ o.label }}</option> }
              </optgroup>
            }
          </select>
        </label>
      </div>
      @if (single()) {
        <label>Что за задача
          <input formControlName="service_note" autocomplete="off" placeholder="Например, оформить шапку профиля" [attr.aria-invalid]="!!error('service_note')" />
          @if (error('service_note'); as e) { <span class="error">{{ e }}</span> }
        </label>
      }
      @if (!lead() || withDate()) {
        <div class="two">
          @if (!lead()) {
            <label>Статус
              <select formControlName="status">
                @for (s of statuses; track s) { <option [value]="s">{{ statusLabels[s] }}</option> }
              </select>
            </label>
          }
          @if (withDate()) {
            <label>Дата обращения, МСК
              <input type="datetime-local" formControlName="created_at" [max]="now" min="2020-01-01T00:00" />
              @if (error('created_at'); as e) { <span class="error">{{ e }}</span> }
            </label>
          }
        </div>
      }
      <label>Сообщение
        <textarea formControlName="message" rows="5" placeholder="Что нужно клиенту"></textarea>
        @if (error('message'); as e) { <span class="error">{{ e }}</span> }
      </label>
      <label>Откуда узнали
        <input formControlName="heard_from" autocomplete="off" placeholder="Со слов клиента, необязательно" [attr.aria-invalid]="!!error('heard_from')" />
        @if (error('heard_from'); as e) { <span class="error">{{ e }}</span> }
      </label>
      @if (failed()) { <p class="error" role="alert">{{ failed() }}</p> }
      <div class="actions">
        <button type="submit" class="ink" [disabled]="saving()">{{ saving() ? 'Сохраняем…' : lead() ? 'Сохранить' : 'Создать заявку' }}</button>
        <button type="button" (click)="cancelled.emit()">Отмена</button>
      </div>
    </form>
  `,
})
export class LeadForm implements OnInit {
  private readonly leads = inject(LeadsService);
  // подписи источников из своих кнопок «UTM и ссылки»
  private readonly presetsLoaded = inject(UtmPresetsService).ensureLoaded();

  /** Карточка для правки; без неё — новая заявка. */
  readonly lead = input<Lead | null>(null);
  readonly saved = output<Lead>();
  readonly cancelled = output<void>();

  protected readonly services = SERVICE_LABELS;
  protected readonly serviceKeys = Object.keys(SERVICE_LABELS);
  /** Источники из коротких ссылок и заявок + текущий у этой заявки — группами, как в «UTM и ссылки». */
  private readonly found = rxResource({ stream: () => this.leads.sources() });
  protected readonly sourceGroups = computed(() => {
    const current = this.lead()?.source_group;
    return sourceMenu([...(this.found.hasValue() ? this.found.value() : []), ...(current ? [current] : [])], 'form');
  });
  protected readonly statuses = STATUSES;
  protected readonly statusLabels: Record<string, string> = STATUS_LABELS;
  protected readonly now = mskInput();

  protected readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(NAME_MAX)] }),
    contact: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(3), Validators.maxLength(CONTACT_MAX)] }),
    service_id: new FormControl('', { nonNullable: true }),
    service_note: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(SERVICE_NOTE_MAX)] }),
    source_group: new FormControl('', { nonNullable: true }),
    status: new FormControl<LeadStatus>('new', { nonNullable: true }),
    created_at: new FormControl(mskInput(), { nonNullable: true }),
    message: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(MESSAGE_MAX)] }),
    heard_from: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(HEARD_FROM_MAX)] }),
  });

  private readonly serviceId = toSignal(this.form.controls.service_id.valueChanges, { initialValue: this.form.controls.service_id.value });
  /** «Отдельная задача» — показываем поле «Что за задача». */
  protected readonly single = computed(() => this.serviceId() === SINGLE);

  protected readonly saving = signal(false);
  protected readonly failed = signal<string | null>(null);
  /** Ошибки полей от сервера. */
  private readonly serverErrors = signal<Record<string, string>>({});
  private readonly submitted = signal(false);

  /** Дату можно задать новой заявке и поправить у заведённой вручную; у заявки с сайта её поставил сервер. */
  protected withDate(): boolean {
    const l = this.lead();
    return !l || l.form['form_type'] === 'manual';
  }

  ngOnInit(): void {
    const l = this.lead();
    if (!l) return;
    this.form.patchValue({
      name: l.name,
      contact: l.contact,
      service_id: (l.form['service_id'] as string | null) ?? '',
      service_note: (l.form['service_note'] as string | null) ?? '',
      source_group: l.source_group ?? '',
      created_at: mskInput(l.created_at),
      message: l.message ?? '',
      heard_from: l.heard_from ?? '',
    });
  }

  protected error(field: string): string | null {
    const server = this.serverErrors()[field];
    if (server) return ERRORS[field]?.[server] ?? 'Проверьте поле';
    const c = this.form.get(field);
    if (!c || !(this.submitted() || c.touched)) return null;
    if ((field === 'name' || field === 'contact') && !String(c.value).trim()) return ERRORS[field]['required'];
    if (c.hasError('minlength')) return ERRORS[field]?.['too_short'] ?? null;
    if (c.hasError('maxlength')) return ERRORS[field]?.['too_long'] ?? null;
    return null;
  }

  save(): void {
    if (this.saving()) return;
    this.submitted.set(true);
    this.serverErrors.set({});
    this.failed.set(null);
    // У другой услуги «Что за задача» скрыто и не сохраняется — не мешает сохранить форму
    if (this.form.controls.service_id.value !== SINGLE) this.form.controls.service_note.setValue('');
    const v = this.form.getRawValue();
    if (this.form.invalid || !v.name.trim() || !v.contact.trim()) {
      this.form.markAllAsTouched();
      return;
    }

    const fields: LeadFields = {
      name: v.name.trim(),
      contact: v.contact.trim(),
      service_id: v.service_id || null,
      service_note: v.service_id === SINGLE ? v.service_note.trim() || null : null,
      source_group: v.source_group || null,
      message: v.message.trim() || null,
      heard_from: v.heard_from.trim() || null,
    };
    const l = this.lead();
    if (!l) fields.status = v.status;
    if (this.withDate() && (!l || v.created_at !== mskInput(l.created_at))) fields.created_at = v.created_at;

    this.saving.set(true);
    (l ? this.leads.update(l.id, fields) : this.leads.create(fields)).subscribe({
      next: (lead) => {
        this.saving.set(false);
        this.saved.emit(lead);
      },
      error: (e: HttpErrorResponse) => {
        this.saving.set(false);
        const body = e.error as ApiError | null;
        if (e.status === 422 && body?.fields) this.serverErrors.set(body.fields);
        else this.failed.set(e.status === 404 ? 'Заявка не найдена.' : 'Не сохранилось. Данные остались в форме — попробуйте ещё раз.');
      },
    });
  }
}
