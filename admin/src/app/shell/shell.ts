import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterOutlet } from '@angular/router';
import { AuthService } from '../core/auth.service';

/** Шапка «Julierez / Админка» и подвал по макету; справа — кто вошёл и выход (в макете там пометка демо). */
@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink],
  template: `
    <main class="page">
      <header class="top">
        <strong><a routerLink="/leads">Julierez</a> <span>　/　Админка</span></strong>
        <span class="who">{{ auth.user() }} <button type="button" class="logout" (click)="logout()">Выйти</button></span>
      </header>
      <router-outlet />
      <footer>Время московское</footer>
    </main>
  `,
})
export class Shell {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  logout(): void {
    this.auth.logout().subscribe(() => void this.router.navigate(['/login']));
  }
}
