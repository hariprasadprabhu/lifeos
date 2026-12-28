import { Routes } from '@angular/router';
import { onboardingGuard, profileGuard } from './core/profile.guard';
import { ShellComponent } from './shell/shell.component';
import { OnboardingComponent } from './onboarding/onboarding.component';

export const routes: Routes = [
  {
    path: 'onboarding',
    canMatch: [onboardingGuard],
    component: OnboardingComponent,
  },
  {
    path: '',
    canMatch: [profileGuard],
    component: ShellComponent,
    children: [
      { path: '', redirectTo: 'home', pathMatch: 'full' },
      { path: 'home', loadComponent: () => import('./home/home.component').then((m) => m.HomeComponent) },
      { path: 'finance', loadComponent: () => import('./finance/finance.component').then((m) => m.FinanceComponent) },
      { path: 'cards', loadComponent: () => import('./cards/cards.component').then((m) => m.CardsComponent) },
      { path: 'health', loadComponent: () => import('./health/health.component').then((m) => m.HealthComponent) },
      { path: 'water', loadComponent: () => import('./health/water.component').then((m) => m.WaterComponent) },
      { path: 'briefing', loadComponent: () => import('./briefing/briefing.component').then((m) => m.BriefingComponent) },
      { path: 'coach', loadComponent: () => import('./coach/coach.component').then((m) => m.CoachComponent) },
      { path: 'settings', loadComponent: () => import('./settings/settings.component').then((m) => m.SettingsComponent) },
    ],
  },
  { path: '**', redirectTo: 'home' },
];
