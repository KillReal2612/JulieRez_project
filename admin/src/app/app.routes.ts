import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth';

export const routes: Routes = [
  {
    path: 'login',
    canMatch: [guestGuard],
    title: 'julierez · Вход',
    loadComponent: () => import('./pages/login/login').then((m) => m.LoginPage),
  },
  {
    path: '',
    canMatch: [authGuard],
    loadComponent: () => import('./shell/shell').then((m) => m.Shell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'leads' },
      { path: 'leads', title: 'julierez · Заявки', loadComponent: () => import('./pages/leads/leads').then((m) => m.LeadsPage) },
      { path: 'leads/new', title: 'julierez · Новая заявка', loadComponent: () => import('./pages/lead/lead-new').then((m) => m.LeadNewPage) },
      { path: 'leads/:id', title: 'julierez · Заявка', loadComponent: () => import('./pages/lead/lead').then((m) => m.LeadPage) },
      { path: 'appearance', title: 'julierez · Оформление', loadComponent: () => import('./pages/appearance/appearance').then((m) => m.AppearancePage) },
      { path: 'links', title: 'julierez · UTM и ссылки', loadComponent: () => import('./pages/links/links').then((m) => m.LinksPage) },
    ],
  },
  { path: '**', redirectTo: 'leads' },
];
