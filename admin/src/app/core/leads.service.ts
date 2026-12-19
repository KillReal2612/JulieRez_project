import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { Lead, LeadFields, LeadList, LeadNote, LeadStatus } from './models';

export interface LeadFilter {
  status: LeadStatus | null;
  source: string | null;
  q: string;
  page: number;
}

@Injectable({ providedIn: 'root' })
export class LeadsService {
  private readonly http = inject(HttpClient);

  /** Адрес списка с фильтром — «← Все заявки» из карточки возвращает туда же. */
  lastListUrl = '/leads';

  private params(filter: Omit<LeadFilter, 'page'>): HttpParams {
    let params = new HttpParams();
    if (filter.status) params = params.set('status', filter.status);
    if (filter.source) params = params.set('source', filter.source);
    if (filter.q) params = params.set('q', filter.q);
    return params;
  }

  list(filter: LeadFilter): Observable<LeadList> {
    return this.http.get<LeadList>('/api/admin/leads', { params: this.params(filter).set('page', filter.page) });
  }

  /** Ссылка на CSV с тем же фильтром: cookie сессии уйдёт сама, отдельный запрос не нужен. */
  csvUrl(filter: Omit<LeadFilter, 'page'>): string {
    const query = this.params(filter).toString();
    return '/api/admin/leads/export' + (query ? '?' + query : '');
  }

  /** Источники для фильтра и формы: из коротких ссылок и пришедших заявок. */
  sources(): Observable<string[]> {
    return this.http.get<{ sources: string[] }>('/api/admin/leads/sources').pipe(map((r) => r.sources));
  }

  get(id: number): Observable<Lead> {
    return this.http.get<Lead>(`/api/admin/leads/${id}`);
  }

  /** Заявка, заведённая вручную. */
  create(fields: LeadFields): Observable<Lead> {
    return this.http.post<Lead>('/api/admin/leads', fields);
  }

  /** Статус и данные заявки: передаются только изменённые поля. */
  update(id: number, fields: LeadFields): Observable<Lead> {
    return this.http.patch<Lead>(`/api/admin/leads/${id}`, fields);
  }

  /** Безвозвратно: заявка, согласие и заметки; в журнал — номер, даты и причина. */
  remove(id: number, reason: string): Observable<void> {
    return this.http.delete<void>(`/api/admin/leads/${id}`, { body: { reason } });
  }

  addNote(id: number, body: string): Observable<LeadNote> {
    return this.http.post<LeadNote>(`/api/admin/leads/${id}/notes`, { body });
  }
}
