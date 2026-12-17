import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, input, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { ApiError } from '../../core/models';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, MatFormFieldModule, MatInputModule, MatButtonModule, MatProgressBarModule],
  template: `
    <main class="wrap">
      <form class="card" [formGroup]="form" (ngSubmit)="submit()" novalidate>
        @if (busy()) { <mat-progress-bar mode="indeterminate" class="progress" /> }
        <h1>Вход в админку</h1>
        @if (expired()) {
          <p class="note">Сессия закончилась. Войдите снова.</p>
        }
        <mat-form-field appearance="outline">
          <mat-label>Логин</mat-label>
          <input matInput formControlName="login" autocomplete="username" autocapitalize="none" spellcheck="false" required />
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Пароль</mat-label>
          <input matInput [type]="showPassword() ? 'text' : 'password'" formControlName="password" autocomplete="current-password" required />
          <button mat-button matSuffix type="button" (click)="showPassword.set(!showPassword())"
                  [attr.aria-pressed]="showPassword()">{{ showPassword() ? 'Скрыть' : 'Показать' }}</button>
        </mat-form-field>
        @if (error()) {
          <p class="error" role="alert">{{ error() }}</p>
        }
        <button mat-flat-button type="submit" [disabled]="busy()">Войти</button>
      </form>
    </main>
  `,
  styles: `
    .wrap { min-height: 100vh; display: grid; place-items: center; padding: 16px; box-sizing: border-box; }
    .card {
      position: relative; overflow: hidden;
      display: flex; flex-direction: column; gap: 4px;
      width: min(400px, 100%); box-sizing: border-box; padding: 32px;
      background: #fff; border-radius: 24px; box-shadow: 0 8px 32px rgb(0 0 0 / 6%);
    }
    .progress { position: absolute; top: 0; left: 0; right: 0; }
    h1 { margin: 0 0 16px; font: var(--mat-sys-headline-small); }
    .note { margin: 0 0 16px; color: var(--jr-muted); }
    .error { margin: 0 0 16px; color: var(--mat-sys-error); }
    button[type='submit'] { height: 48px; }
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
    if (err.status === 429) {
      const minutes = body?.retry_after_minutes ?? 15;
      return `Слишком много неудачных попыток. Попробуйте через ${minutes} мин.`;
    }
    if (err.status === 0) return 'Нет связи с сервером. Проверьте интернет.';
    return 'Сервер не ответил. Попробуйте позже.';
  }
}
