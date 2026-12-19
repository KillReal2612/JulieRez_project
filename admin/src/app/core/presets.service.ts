import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { UtmPreset, customPresets } from './site';

/** Поля новой кнопки (api UtmPresetQuery::parse). */
export type NewPreset = Pick<UtmPreset, 'kind' | 'label' | 'value'> & Partial<Pick<UtmPreset, 'medium' | 'source_group' | 'slug' | 'scope' | 'dated'>>;

/**
 * Свои кнопки «UTM и ссылки» (GET/POST/DELETE /api/admin/link-presets).
 * Список лежит в customPresets (site.ts) — кнопки, разбор меток и подписи источников в заявках берут его оттуда.
 */
@Injectable({ providedIn: 'root' })
export class UtmPresetsService {
  private readonly http = inject(HttpClient);
  private loaded = false;

  /** Один раз за сессию вкладки; повторные вызовы ничего не делают. */
  ensureLoaded(): void {
    if (this.loaded) return;
    this.loaded = true;
    this.http.get<{ items: UtmPreset[] }>('/api/admin/link-presets').subscribe({
      next: (r) => customPresets.set(r.items),
      error: () => (this.loaded = false),
    });
  }

  add(preset: NewPreset): Observable<UtmPreset> {
    return this.http.post<UtmPreset>('/api/admin/link-presets', preset).pipe(tap((p) => customPresets.update((list) => [...list, p])));
  }

  remove(id: number): Observable<void> {
    return this.http.delete<void>(`/api/admin/link-presets/${id}`).pipe(tap(() => customPresets.update((list) => list.filter((p) => p.id !== id))));
  }
}
