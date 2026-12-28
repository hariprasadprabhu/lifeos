import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ProfileService } from '../core/profile.service';

@Component({
  selector: 'app-shell',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  template: `
    <div class="app-shell">
      <header class="top-bar">
        <a routerLink="/home" class="wordmark"><b aria-hidden="true">♥</b> Life<span>OS</span></a>
        <div class="top-actions">
          <button class="theme-button" type="button" (click)="toggleTheme()" aria-label="Toggle theme">
            {{ isDark() ? 'Light' : 'Dark' }}
          </button>
          <a routerLink="/settings" class="avatar" aria-label="Open settings">{{ initial() }}</a>
        </div>
      </header>
      <main class="page">
        <router-outlet />
      </main>
      <a class="quick-action" routerLink="/finance" [queryParams]="{ add: 1 }" aria-label="Add expense">+</a>
      <nav class="bottom-nav" aria-label="Main navigation">
        <a routerLink="/home" routerLinkActive="active"><span>⌂</span>Home</a>
        <a routerLink="/finance" routerLinkActive="active"><span>₹</span>Finance</a>
        <a routerLink="/cards" routerLinkActive="active"><span>▭</span>Cards</a>
        <a routerLink="/health" routerLinkActive="active"><span>♡</span>Health</a>
        <a routerLink="/coach" routerLinkActive="active"><span>✦</span>AI Coach</a>
      </nav>
    </div>
  `,
})
export class ShellComponent {
  private readonly profiles = inject(ProfileService);
  readonly initial = computed(() => this.profiles.profile()?.name.slice(0, 1).toUpperCase() || 'L');
  readonly isDark = computed(() => {
    const theme = this.profiles.profile()?.theme;
    return theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  });

  async toggleTheme(): Promise<void> {
    const profile = this.profiles.profile();
    if (!profile) return;
    const nextTheme = this.isDark() ? 'light' : 'dark';
    await this.profiles.save({ ...profile, theme: nextTheme });
  }
}
