import { AfterViewInit, Component, ElementRef, input, output, viewChild } from '@angular/core';
import { ClickStats } from './click-stats';

/** Окно «Клики» одной ссылки (макет A «Статистика кликов»): открывается по числу кликов в списке и из вкладки «Статистика». */
@Component({
  selector: 'app-clicks-dialog',
  imports: [ClickStats],
  template: `
    <dialog #dialog class="qr-dialog stats-dialog" tabindex="-1" aria-labelledby="clicks-title" (close)="closed.emit()" (click)="backdrop($event)">
      <div class="qr-head">
        <div>
          <h2 id="clicks-title">Клики · {{ link().name }}</h2>
          <small>{{ link().short_url.replace('https://', '') }} · переходы по короткой ссылке, время московское</small>
        </div>
        <button type="button" class="qr-close" aria-label="Закрыть" (click)="close()">✕</button>
      </div>
      <app-click-stats [link]="link().id" />
    </dialog>
  `,
})
export class ClicksDialog implements AfterViewInit {
  readonly link = input.required<{ id: number; name: string; short_url: string }>();
  readonly closed = output<void>();
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  ngAfterViewInit(): void {
    const dialog = this.dialog().nativeElement;
    dialog.showModal();
    dialog.focus(); // фокус на окно, а не на ✕
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  protected backdrop(event: MouseEvent): void {
    if (event.target === this.dialog().nativeElement) this.close();
  }
}
