import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, computed, inject, input, signal, viewChild } from '@angular/core';
import { NewPreset, UtmPresetsService } from '../../core/presets.service';
import { PLATFORMS, PresetKind, SourceGroupKey, campaignPresets, formatsFor, linkPresets, mediumPresets, termPresets } from '../../core/site';

/** «только для …»: ключ форматов → где. */
const SCOPE_LABELS: Record<string, string> = {
  ...Object.fromEntries(PLATFORMS.map((p) => [p.prefix, p.label])),
  pinterest: 'Pinterest', hh: 'HH', avito: 'Авито', chat: 'чатов вакансий', email: 'писем', offline: 'офлайна', other: 'других источников',
};
const VALUE = /^[a-z0-9][a-z0-9_.-]{0,99}$/;
const FORMAT = /^[a-z][a-z0-9]{0,23}$/;
const FORMAT_RESERVED = ['qr', ...PLATFORMS.map((p) => p.prefix)];
const SLUG = /^[a-z0-9](?:[a-z0-9-]{0,18}[a-z0-9])?$/;

/**
 * «+» в конце ряда кнопок «UTM и ссылки»: Юля добавляет свою кнопку — источник, канал, кампанию,
 * формат контента или ключевое слово. Кнопка сохраняется на сервере и сразу видна везде, в том числе в заявках.
 */
@Component({
  selector: 'app-preset-add',
  template: `
    @if (!open()) {
      <button type="button" class="chip chip-add" [title]="'Добавить свою кнопку: ' + what()" (click)="start()" [attr.aria-label]="'Добавить свою кнопку: ' + what()">+</button>
    } @else {
      <div class="preset-form" role="group" [attr.aria-label]="'Новая кнопка: ' + what()" (keydown)="key($event)">
        <label>Подпись
          <input #first [value]="label()" (input)="label.set(val($event))" maxlength="40" placeholder="Как на кнопке" autocomplete="off" />
        </label>
        <label>{{ kind() === 'content' ? 'Код формата' : kind() === 'source' ? 'utm_source' : 'Значение' }}
          <input [value]="value()" (input)="value.set(val($event).toLowerCase())" maxlength="100" autocomplete="off" autocapitalize="none" spellcheck="false"
                 [placeholder]="kind() === 'content' ? 'webinar' : kind() === 'source' ? 'katya_ivanova' : 'latinica_strochnymi'" />
        </label>
        @if (kind() === 'source') {
          <label>Канал · utm_medium
            <input [value]="medium()" (input)="medium.set(val($event).toLowerCase())" list="preset-mediums" autocomplete="off" autocapitalize="none" spellcheck="false" />
            <datalist id="preset-mediums">@for (m of mediums(); track m.value) { <option [value]="m.value">{{ m.label }}</option> }</datalist>
          </label>
          <label>Начало ссылки
            <input [value]="slug()" (input)="slug.set(val($event).toLowerCase())" maxlength="20" [placeholder]="slugHint()" autocomplete="off" autocapitalize="none" spellcheck="false" />
          </label>
        }
        @if (kind() === 'content') {
          <label class="qr-toggle"><input type="checkbox" [checked]="dated()" (change)="dated.set(!dated())" /> С датой публикации</label>
          @if (scopeLabel(); as where) {
            <label class="qr-toggle"><input type="checkbox" [checked]="onlyHere()" (change)="onlyHere.set(!onlyHere())" /> Только для {{ where }}</label>
          }
        }
        <span class="preset-form-actions">
          <button type="button" class="chip active" [disabled]="saving()" (click)="save()">Сохранить</button>
          <button type="button" class="chip" (click)="open.set(false)">Отмена</button>
        </span>
        @if (error()) { <span class="error" role="alert">{{ error() }}</span> }
      </div>
    }
  `,
})
export class PresetAdd {
  private readonly presets = inject(UtmPresetsService);

  readonly kind = input.required<PresetKind>();
  /** Источник: в какую группу кнопок. */
  readonly group = input<SourceGroupKey>('other');
  /** Что сейчас в поле метки — подставляем как значение. */
  readonly current = input('');
  /** Источник: что сейчас в поле канала. */
  readonly currentMedium = input('');
  /** Формат: ключ форматов площадки (inst, chat, other…). */
  readonly scope = input<string | null>(null);

  private readonly first = viewChild<ElementRef<HTMLInputElement>>('first');

  protected readonly open = signal(false);
  protected readonly label = signal('');
  protected readonly value = signal('');
  protected readonly medium = signal('');
  protected readonly slug = signal('');
  protected readonly dated = signal(true);
  protected readonly onlyHere = signal(true);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly mediums = mediumPresets;

  protected readonly what = computed(() => ({ source: 'источник', medium: 'канал', campaign: 'кампания', content: 'формат контента', term: 'ключевое слово' })[this.kind()]);
  protected readonly scopeLabel = computed(() => SCOPE_LABELS[this.scope() ?? ''] ?? null);
  protected readonly slugHint = computed(() => this.value().replace(/[_.]/g, '-').slice(0, 20) || 'katya');

  protected val(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected start(): void {
    const current = this.current().trim().toLowerCase();
    this.label.set('');
    this.value.set(this.kind() === 'content' ? '' : current);
    this.medium.set(this.currentMedium().trim().toLowerCase() || (this.group() === 'influencer' ? 'influencer_paid' : this.group() === 'job_chats' ? 'job_chat' : 'social'));
    this.slug.set('');
    this.dated.set(true);
    this.onlyHere.set(this.scope() !== null && this.scope() !== 'other');
    this.error.set(null);
    this.open.set(true);
    setTimeout(() => this.first()?.nativeElement.focus());
  }

  /** Enter — сохранить, Esc — закрыть форму (а не окно и не страницу). */
  protected key(event: KeyboardEvent): void {
    if (event.key === 'Enter' && (event.target as HTMLElement).tagName === 'INPUT' && (event.target as HTMLInputElement).type !== 'checkbox') {
      event.preventDefault();
      this.save();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.open.set(false);
    }
  }

  /** Такая кнопка уже есть — встроенная или своя. */
  private exists(value: string, scope: string | null): boolean {
    switch (this.kind()) {
      case 'source': return linkPresets().some((p) => p.source === value);
      case 'medium': return mediumPresets().some((p) => p.value === value);
      case 'campaign': return campaignPresets().some((p) => p.value === value);
      case 'term': return termPresets().some((p) => p.value === value);
      case 'content': return formatsFor(scope ?? this.scope() ?? 'other').some((f) => f.prefix === value);
    }
  }

  protected save(): void {
    if (this.saving()) return;
    const kind = this.kind(), label = this.label().trim(), value = this.value().trim();
    const scope = kind === 'content' && this.onlyHere() && this.scopeLabel() ? this.scope() : null;
    const error = !label ? 'Впишите подпись кнопки'
      : kind === 'content' ? (!FORMAT.test(value) || FORMAT_RESERVED.includes(value) ? 'Код формата — латиница и цифры, без «_» и пробелов' : null)
      : !VALUE.test(value) ? 'Значение — латиницей строчными, вместо пробела «_»' : null;
    const sourceError = kind !== 'source' ? null
      : !VALUE.test(this.medium().trim()) ? 'Канал — латиницей строчными: social, influencer_paid…'
      : this.slug().trim() && !SLUG.test(this.slug().trim()) ? 'Начало ссылки — латиница, цифры и «-», до 20 символов' : null;
    const message = error ?? sourceError ?? (this.exists(value, scope) ? 'Такая кнопка уже есть' : null);
    if (message) {
      this.error.set(message);
      return;
    }

    const preset: NewPreset = { kind, label, value };
    if (kind === 'source') Object.assign(preset, { medium: this.medium().trim(), source_group: this.group(), slug: this.slug().trim() || null });
    if (kind === 'content') Object.assign(preset, { scope, dated: this.dated() });
    this.saving.set(true);
    this.presets.add(preset).subscribe({
      next: () => {
        this.saving.set(false);
        this.open.set(false);
      },
      error: (e: HttpErrorResponse) => {
        this.saving.set(false);
        this.error.set(e.status === 409 ? 'Такая кнопка уже есть' : e.status === 422 ? 'Проверьте поля' : 'Не сохранилось — попробуйте ещё раз');
      },
    });
  }
}
