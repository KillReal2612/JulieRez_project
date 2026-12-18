import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ShortLink, ShortLinkFields, ShortLinkList } from './models';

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

  /** Короткий идентификатор не меняется: ссылка уже может быть опубликована. */
  update(id: number, fields: ShortLinkFields): Observable<ShortLink> {
    return this.http.patch<ShortLink>(`/api/admin/links/${id}`, fields);
  }
}
