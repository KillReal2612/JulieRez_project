import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ClickStats, ClickStep, RecentClick, ShortLink, ShortLinkFields, ShortLinkList } from './models';

export interface LinkFilter {
  q: string;
  source: string | null;
  status: 'active' | 'inactive' | null;
}

/** Раздел «UTM и ссылки»: генератор коротких ссылок и их список. */
@Injectable({ providedIn: 'root' })
export class LinksService {
  private readonly http = inject(HttpClient);

  list(filter: LinkFilter): Observable<ShortLinkList> {
    let params = new HttpParams();
    if (filter.q) params = params.set('q', filter.q);
    if (filter.source) params = params.set('source', filter.source);
    if (filter.status) params = params.set('status', filter.status);
    return this.http.get<ShortLinkList>('/api/admin/links', { params });
  }

  /** Пустой slug — сервер подберёт свободный сам. */
  create(fields: ShortLinkFields): Observable<ShortLink> {
    return this.http.post<ShortLink>('/api/admin/links', fields);
  }

  /** Клики по периоду: link — одна ссылка, без него — все; from 'all' — с первого записанного клика. Даты московские. */
  clicks(query: { link?: number; from?: string; to?: string; step?: ClickStep }): Observable<ClickStats> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query)) if (value != null) params = params.set(key, String(value));
    return this.http.get<ClickStats>('/api/admin/links/clicks', { params });
  }

  /** «Последние клики» дальше: before — id последнего показанного клика. */
  recentClicks(query: { link?: number; from: string; to: string; before: number }): Observable<{ items: RecentClick[] }> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query)) if (value != null) params = params.set(key, String(value));
    return this.http.get<{ items: RecentClick[] }>('/api/admin/links/clicks/recent', { params });
  }

  /** Короткий идентификатор не меняется: ссылка уже может быть опубликована. */
  update(id: number, fields: ShortLinkFields): Observable<ShortLink> {
    return this.http.patch<ShortLink>(`/api/admin/links/${id}`, fields);
  }
}
