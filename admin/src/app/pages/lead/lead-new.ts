import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { LeadsService } from '../../core/leads.service';
import { Lead } from '../../core/models';
import { LeadForm } from './lead-form';

/** «Новая заявка»: обращение пришло не через сайт — звонок, личное сообщение, рекомендация. */
@Component({
  selector: 'app-lead-new',
  imports: [LeadForm],
  template: `
    <button type="button" class="back" (click)="back()">←　Все заявки</button>
    <h1>Новая заявка</h1>
    <section class="pad narrow">
      <app-lead-form (saved)="open($event)" (cancelled)="back()" />
    </section>
  `,
})
export class LeadNewPage {
  private readonly leads = inject(LeadsService);
  private readonly router = inject(Router);

  open(lead: Lead): void {
    void this.router.navigate(['/leads', lead.id], { replaceUrl: true });
  }

  back(): void {
    void this.router.navigateByUrl(this.leads.lastListUrl);
  }
}
