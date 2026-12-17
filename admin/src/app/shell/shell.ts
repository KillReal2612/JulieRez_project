import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../core/auth.service';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, MatButtonModule],
  template: `
    <header class="bar">
      <a class="brand" routerLink="/leads">Юлия Резниченко <span>· админка</span></a>
      <nav class="nav" aria-label="Разделы">
        <a routerLink="/leads" routerLinkActive="is-active">Заявки</a>
      </nav>
      <span class="user">{{ auth.user() }}</span>
      <button mat-stroked-button type="button" (click)="logout()">Выйти</button>
    </header>
    <main class="main"><router-outlet /></main>
  `,
  styles: `
    .bar {
      position: sticky; top: 0; z-index: 10;
      display: flex; align-items: center; gap: 24px;
      padding: 12px 24px;
      background: rgb(245 245 247 / 80%);
      backdrop-filter: blur(16px) saturate(160%);
      border-bottom: 1px solid var(--jr-line);
    }
    .brand { font: var(--mat-sys-title-medium); text-decoration: none; }
    .brand span { color: var(--jr-muted); }
    .nav { display: flex; gap: 8px; flex: 1; }
    .nav a { padding: 6px 14px; border-radius: 999px; text-decoration: none; color: var(--jr-muted); }
    .nav a.is-active { background: #fff; color: var(--jr-text); box-shadow: 0 1px 2px rgb(0 0 0 / 8%); }
    .user { color: var(--jr-muted); }
    .main { max-width: 1200px; margin: 0 auto; padding: 24px; }
    @media (max-width: 700px) {
      .bar { gap: 12px; padding: 10px 16px; }
      .brand span, .user { display: none; }
      .main { padding: 16px 12px; }
    }
  `,
})
export class Shell {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  logout(): void {
    this.auth.logout().subscribe(() => void this.router.navigate(['/login']));
  }
}
