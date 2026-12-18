import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, input, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { ApiError } from '../../core/models';

/** Вход в палитре макета админки: светлый фон, белая карточка, поля #f5f5f7, чёрная кнопка. */
@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule],
  template: `
    <main class="login">
      <form class="card" [formGroup]="form" (ngSubmit)="submit()" novalidate>
        <strong class="brand">julierez <span>　/　админка</span></strong>
        <h1>Вход</h1>
        @if (expired()) { <p class="hint">Сессия закончилась. Войдите снова.</p> }
        <label>
          <span>Логин</span>
          <input formControlName="login" autocomplete="username" autocapitalize="none" spellcheck="false" required />
        </label>
        <div class="field">
          <label for="password">Пароль</label>
          <span class="pw">
            <input id="password" [type]="showPassword() ? 'text' : 'password'" formControlName="password" autocomplete="current-password" required />
            <button type="button" class="show" (click)="showPassword.set(!showPassword())" [attr.aria-pressed]="showPassword()"
                    aria-label="Показать пароль">{{ showPassword() ? 'Скрыть' : 'Показать' }}</button>
          </span>
        </div>
        @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
        <button type="submit" class="ink" [disabled]="busy()">{{ busy() ? 'Входим…' : 'Войти' }}</button>
      </form>
    </main>
  `,
  styles: `
    .login { min-height: 100vh; display: grid; place-items: center; padding: 16px; }
    .card { display: flex; flex-direction: column; gap: 14px; width: min(400px, 100%); padding: 30px; background: #fff; border-radius: 23px; }
    .brand { font-size: 23px; letter-spacing: -1px; }
    .brand span { font-size: 14px; color: #686963; font-weight: 400; letter-spacing: 0; }
    h1 { margin: 10px 0 4px; font-size: 32px; }
    .hint { margin: 0; color: #696c68; font-size: 14px; }
    label, .field { display: grid; gap: 6px; font-size: 13px; color: #696c68; }
    input { width: 100%; background: #f5f5f7; color: #181917; font-size: 15px; }
    .pw { position: relative; display: block; }
    .pw input { padding-right: 96px; }
    .show { position: absolute; right: 4px; top: 50%; transform: translateY(-50%); background: none; padding: 6px 10px; font-size: 13px; color: #626560; }
    .show:hover { box-shadow: none; color: #181917; }
    .error { margin: 0; font-size: 14px; }
    button[type='submit'] { margin-top: 6px; padding: 13px 15px; font-weight: 500; }
  `,
})
export class LoginPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  /** ?next=/leads/5 — куда вернуться после входа. */
  readonly next = input<string>();
  readonly expired = input<string>();

  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly showPassword = signal(false);

  protected readonly form = new FormGroup({
    login: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    password: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });

  submit(): void {
    if (this.busy()) return;
    if (this.form.invalid) {
      this.error.set('Введите логин и пароль.');
      return;
    }
    const { login, password } = this.form.getRawValue();
    this.busy.set(true);
    this.error.set(null);
    this.auth.login(login.trim(), password).subscribe({
      next: () => {
        const next = this.next();
        // Только свой путь: «//evil.example» или абсолютный адрес не принимаем
        const target = next && /^\/(?!\/)/.test(next) && !next.startsWith('/login') ? next : '/leads';
        void this.router.navigateByUrl(target);
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.form.controls.password.reset();
        this.error.set(this.message(err));
      },
    });
  }

  private message(err: unknown): string {
    if (!(err instanceof HttpErrorResponse)) return 'Что-то пошло не так. Попробуйте ещё раз.';
    const body = err.error as Partial<ApiError> | null;
    if (err.status === 401) return 'Неверный логин или пароль.';
    if (err.status === 429) return `Слишком много неудачных попыток. Попробуйте через ${body?.retry_after_minutes ?? 15} мин.`;
    if (err.status === 0) return 'Нет связи с сервером. Проверьте интернет.';
    return 'Сервер не ответил. Попробуйте позже.';
  }
}
