import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../core/auth.service';

/** Шапка «julierez / админка» с разделами и подвал по макету; справа — кто вошёл и выход (в макете там пометка демо). */
@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <main class="page">
      <header class="top">
        <strong><a routerLink="/leads">julierez</a> <span>　/　админка</span></strong>
        <nav class="sections" aria-label="Разделы">
          <a routerLink="/leads" routerLinkActive="active" ariaCurrentWhenActive="page">Заявки</a>
          <a routerLink="/links" routerLinkActive="active" ariaCurrentWhenActive="page">UTM и ссылки</a>
          <a routerLink="/appearance" routerLinkActive="active" ariaCurrentWhenActive="page">Оформление</a>
        </nav>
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
