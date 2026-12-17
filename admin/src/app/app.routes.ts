import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth';

export const routes: Routes = [
  {
    path: 'login',
    canMatch: [guestGuard],
    title: 'Вход — админка',
    loadComponent: () => import('./pages/login/login').then((m) => m.LoginPage),
  },
  {
    path: '',
    canMatch: [authGuard],
    loadComponent: () => import('./shell/shell').then((m) => m.Shell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'leads' },
      { path: 'leads', title: 'Заявки', loadComponent: () => import('./pages/leads/leads').then((m) => m.LeadsPage) },
      { path: 'leads/:id', title: 'Заявка', loadComponent: () => import('./pages/lead/lead').then((m) => m.LeadPage) },
    ],
  },
  { path: '**', redirectTo: 'leads' },
];
