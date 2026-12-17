import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Lead, LeadList, LeadStatus } from './models';

@Injectable({ providedIn: 'root' })
export class LeadsService {
  private readonly http = inject(HttpClient);

  /** Адрес списка с фильтром и страницей — «← Все заявки» из карточки возвращает туда же. */
  lastListUrl = '/leads';

  list(filter: { status: LeadStatus | null; q: string; page: number }): Observable<LeadList> {
    let params = new HttpParams().set('page', filter.page);
    if (filter.status) params = params.set('status', filter.status);
    if (filter.q) params = params.set('q', filter.q);
    return this.http.get<LeadList>('/api/admin/leads', { params });
  }

  get(id: number): Observable<Lead> {
    return this.http.get<Lead>(`/api/admin/leads/${id}`);
  }

  update(id: number, changes: { status?: LeadStatus; note?: string | null }): Observable<Lead> {
    return this.http.patch<Lead>(`/api/admin/leads/${id}`, changes);
  }
}
