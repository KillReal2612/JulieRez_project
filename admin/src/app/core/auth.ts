import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';
import { catchError, map, throwError } from 'rxjs';
import { AuthService } from './auth.service';

/** Пускает в разделы только после входа. */
export const authGuard: CanMatchFn = (_route, segments) => {
  const router = inject(Router);
  const next = '/' + segments.map((s) => s.path).join('/');
  return inject(AuthService)
    .check()
    .pipe(map((ok) => ok || router.createUrlTree(['/login'], { queryParams: next !== '/' ? { next } : {} })));
};

/** Страница входа не нужна тому, кто уже вошёл. */
export const guestGuard: CanMatchFn = () => {
  const router = inject(Router);
  return inject(AuthService)
    .check()
    .pipe(map((ok) => (ok ? router.createUrlTree(['/leads']) : true)));
};

/**
 * 401 на любом запросе кроме входа — вход больше не действует: «Выйти» на другой вкладке, смена пароля
 * или 30 дней без захода (сессию после простоя сервер восстанавливает сам по cookie «запомнить меня»).
 */
export const sessionInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return next(req).pipe(
    catchError((err: unknown) => {
      const expired = err instanceof HttpErrorResponse && err.status === 401 && !req.url.endsWith('/login') && !req.url.endsWith('/me');
      if (expired && auth.user()) {
        auth.user.set(null);
        void router.navigate(['/login'], { queryParams: { next: router.url, expired: 1 } });
      }
      return throwError(() => err);
    }),
  );
};
