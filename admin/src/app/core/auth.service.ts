import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, catchError, map, of, tap } from 'rxjs';

/** Сессия админки: cookie jr_admin (HttpOnly) ставит и проверяет API, здесь — только кто вошёл. */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);

  /** undefined — ещё не проверяли, null — не вошли. */
  readonly user = signal<string | null | undefined>(undefined);

  check(): Observable<boolean> {
    if (this.user() !== undefined) return of(this.user() !== null);
    return this.http.get<{ login: string }>('/api/admin/me').pipe(
      tap((r) => this.user.set(r.login)),
      map(() => true),
      catchError(() => {
        this.user.set(null);
        return of(false);
      }),
    );
  }

  login(login: string, password: string): Observable<string> {
    return this.http
      .post<{ login: string }>('/api/admin/login', { login, password })
      .pipe(map((r) => r.login), tap((l) => this.user.set(l)));
  }

  logout(): Observable<unknown> {
    return this.http.post('/api/admin/logout', null).pipe(
      catchError(() => of(null)),
      tap(() => this.user.set(null)),
    );
  }
}
