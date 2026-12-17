import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth';

export const routes: Routes = [
  {
    path: 'login',
    canMatch: [guestGuard],
    title: 'Julierez · Вход',
    loadComponent: () => import('./pages/login/login').then((m) => m.LoginPage),
  },
  {
    path: '',
    canMatch: [authGuard],
    loadComponent: () => import('./shell/shell').then((m) => m.Shell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'leads' },
      { path: 'leads', title: 'Julierez · Заявки', loadComponent: () => import('./pages/leads/leads').then((m) => m.LeadsPage) },
      { path: 'leads/new', title: 'Julierez · Новая заявка', loadComponent: () => import('./pages/lead/lead-new').then((m) => m.LeadNewPage) },
      { path: 'leads/:id', title: 'Julierez · Заявка', loadComponent: () => import('./pages/lead/lead').then((m) => m.LeadPage) },
    ],
  },
  { path: '**', redirectTo: 'leads' },
];
