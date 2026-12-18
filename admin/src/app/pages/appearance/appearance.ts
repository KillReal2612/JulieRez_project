import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, effect, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ApiError } from '../../core/models';
import { MskPipe } from '../../core/msk';

interface WinterSettings {
  enabled: boolean;
  starts_on: string | null;
  ends_on: string | null;
  /** Показывается ли сейчас — с учётом дат (московских). */
  active: boolean;
  updated_at: string | null;
  updated_by: string | null;
}

const ERRORS: Record<string, string> = {
  invalid: 'Проверьте дату',
  before_start: 'Дата окончания раньше даты начала',
};

/** «Оформление»: глобальный выключатель зимней темы сайта и даты её показа (api AdminSettingsController). */
@Component({
  selector: 'app-appearance',
  imports: [ReactiveFormsModule, MskPipe],
  template: `
    <div class="row"><h1>Оформление</h1></div>
    <section class="pad narrow">
      <div class="row gen-head">
        <h2>Зимнее оформление · Winter Edition</h2>
        @if (settings.hasValue()) {
          <span class="pill {{ settings.value().active ? 'p0' : 'p2' }}">{{ settings.value().active ? 'Сейчас на сайте' : 'Сейчас не показывается' }}</span>
        }
      </div>
      <p class="muted intro">Снег по всему сайту, стеклянная ёлочка на главной и кнопка со снежинкой в шапке — ею посетитель может выключить снег у себя.</p>

      @if (settings.error()) {
        <p class="error">Не удалось загрузить настройки. <button type="button" (click)="settings.reload()">Повторить</button></p>
      } @else if (settings.hasValue()) {
        <form class="form" [formGroup]="form" (submit)="$event.preventDefault(); save()" novalidate>
          <label class="switch">
            <input type="checkbox" formControlName="enabled" role="switch" />
            <span class="track" aria-hidden="true"></span>
            <span><b>{{ form.controls.enabled.value ? 'Включено' : 'Выключено' }}</b><small>Главный выключатель для всех посетителей</small></span>
          </label>
          <div class="two">
            <div class="field">
              <span class="field-label"><label for="w-from">Показывать с</label></span>
              <input id="w-from" type="date" formControlName="starts_on" [attr.aria-invalid]="!!errors()['starts_on']" />
              @if (errors()['starts_on']; as e) { <span class="error">{{ message(e) }}</span> }
            </div>
            <div class="field">
              <span class="field-label"><label for="w-to">по (включительно)</label></span>
              <input id="w-to" type="date" formControlName="ends_on" [attr.aria-invalid]="!!errors()['ends_on']" />
              @if (errors()['ends_on']; as e) { <span class="error">{{ message(e) }}</span> }
            </div>
          </div>
          <small>Даты необязательны и считаются по Москве. Без дат тема работает, пока включена. Посетители увидят изменение в течение 10 минут.</small>
          @if (failed()) { <p class="error" role="alert">{{ failed() }}</p> }
          @if (saved()) { <p class="notice" role="status">Сохранено.</p> }
          <div class="actions">
            <button type="submit" class="ink" [disabled]="saving()">{{ saving() ? 'Сохраняем…' : 'Сохранить' }}</button>
            <a class="btn" href="https://julierez.ru/" target="_blank" rel="noopener">Открыть сайт ↗</a>
          </div>
          @if (settings.value().updated_at) {
            <small>Изменено {{ settings.value().updated_at | msk: 'long' }}{{ settings.value().updated_by ? ' · ' + settings.value().updated_by : '' }}</small>
          }
        </form>
      } @else {
        <p class="muted">Загружаем…</p>
      }
    </section>
  `,
})
export class AppearancePage {
  private readonly http = inject(HttpClient);

  protected readonly form = new FormGroup({
    enabled: new FormControl(false, { nonNullable: true }),
    starts_on: new FormControl('', { nonNullable: true }),
    ends_on: new FormControl('', { nonNullable: true }),
  });
  protected readonly settings = rxResource({
    stream: () => this.http.get<WinterSettings>('/api/admin/settings/winter'),
  });
  protected readonly saving = signal(false);
  protected readonly saved = signal(false);
  protected readonly failed = signal<string | null>(null);
  protected readonly errors = signal<Record<string, string>>({});

  constructor() {
    // Форма — по настройкам с сервера: при загрузке и после сохранения
    effect(() => {
      if (!this.settings.hasValue()) return;
      const s = this.settings.value();
      this.form.reset({ enabled: s.enabled, starts_on: s.starts_on ?? '', ends_on: s.ends_on ?? '' });
    });
  }

  protected message(code: string): string {
    return ERRORS[code] ?? 'Проверьте поле';
  }

  save(): void {
    if (this.saving()) return;
    const v = this.form.getRawValue();
    this.saving.set(true);
    this.saved.set(false);
    this.failed.set(null);
    this.errors.set({});
    this.http.put<WinterSettings>('/api/admin/settings/winter', {
      enabled: v.enabled, starts_on: v.starts_on || null, ends_on: v.ends_on || null,
    }).subscribe({
      next: (s) => {
        this.saving.set(false);
        this.saved.set(true);
        this.settings.set(s);
      },
      error: (e: HttpErrorResponse) => {
        this.saving.set(false);
        const body = e.error as ApiError | null;
        if (e.status === 422 && body?.fields) this.errors.set(body.fields);
        else this.failed.set('Не сохранилось. Попробуйте ещё раз.');
      },
    });
  }
}
