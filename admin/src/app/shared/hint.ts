import { Component, ElementRef, HostListener, inject, input, signal } from '@angular/core';

let nextId = 0;

/**
 * Иконка ⓘ с подсказкой: на компьютере — при наведении, на телефоне — по нажатию (повторное нажатие,
 * Esc или нажатие мимо закрывают). С клавиатуры — фокус показывает, Esc прячет.
 * Подсказка растягивается на ширину поля-родителя (.field), поэтому не вылезает за экран.
 */
@Component({
  selector: 'app-hint',
  template: `
    <button type="button" class="hint-icon" [attr.aria-label]="'Подсказка: ' + label()" [attr.aria-expanded]="open()"
            [attr.aria-describedby]="open() ? id : null"
            (pointerenter)="hover($event, true)" (pointerleave)="hover($event, false)"
            (focus)="open.set(true)" (blur)="open.set(false)" (click)="toggle($event)">
      <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
        <circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" stroke-width="1.3" />
        <circle cx="8" cy="4.9" r=".95" fill="currentColor" />
        <path d="M8 7.2v4.6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
      </svg>
    </button>
    @if (open()) {
      <span class="hint-tip" role="tooltip" [id]="id"><ng-content /></span>
    }
  `,
})
export class Hint {
  readonly label = input.required<string>();

  protected readonly id = `hint-${++nextId}`;
  protected readonly open = signal(false);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  /** Подсказка открыта нажатием: уход мыши её не закрывает. */
  private pinned = false;

  protected hover(event: PointerEvent, inside: boolean): void {
    if (event.pointerType !== 'mouse' || this.pinned) return;
    this.open.set(inside);
  }

  protected toggle(event: MouseEvent): void {
    event.preventDefault();
    this.pinned = !this.pinned || !this.open();
    this.open.set(this.pinned);
  }

  @HostListener('document:pointerdown', ['$event'])
  protected outside(event: PointerEvent): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) this.close();
  }

  @HostListener('document:keydown.escape')
  protected close(): void {
    this.pinned = false;
    this.open.set(false);
  }
}
