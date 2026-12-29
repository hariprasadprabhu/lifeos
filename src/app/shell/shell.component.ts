import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ProfileService } from '../core/profile.service';
import { FinanceService, MonthCloseSummary } from '../core/finance.service';
import { CoachService } from '../core/coach.service';
import { AiReport } from '../core/models';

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

      @if (monthClose(); as summary) {
        <div class="modal-backdrop closeout-backdrop">
          <section class="modal-sheet month-close-modal" role="dialog" aria-modal="true" aria-labelledby="month-close-title">
            <div class="modal-handle"></div>
            <p class="eyebrow">MONTHLY CLOSEOUT</p>
            <h2 id="month-close-title">{{ summary.previousMonthLabel }} is ready to close</h2>
            <p class="muted">Review the final tally. Add or edit any missed expenses before starting this month fresh.</p>
            <div class="closeout-totals">
              <div><span>Income</span><strong>{{ profiles.money(summary.income) }}</strong></div>
              <div><span>Total spent</span><strong class="negative-amount">{{ profiles.money(-summary.spent) }}</strong></div>
              <div><span>Transactions</span><strong>{{ summary.expenses.length }}</strong></div>
            </div>
            @if (summary.expenses.length) {
              <div class="closeout-expenses">
                @for (expense of summary.expenses.slice(0, 3); track expense.id) {
                  <div><span>{{ expense.note || expense.category }}</span><strong>{{ profiles.money(-expense.amount) }}</strong></div>
                }
              </div>
            }
            <button class="button primary full-width" (click)="closeMonth()">Done — start {{ currentMonthLabel() }}</button>
            @if (monthlyReview()) {
              <a class="button secondary full-width" routerLink="/coach" [queryParams]="{ month: monthlyReview()!.month }">Review outcomes and add context</a>
            } @else if (reviewLoading()) {
              <p class="muted form-note">Preparing {{ summary.previousMonthLabel }} outcomes…</p>
            } @else if (reviewError()) {
              <p class="error-banner">{{ reviewError() }}</p>
            }
            <button class="button secondary full-width" (click)="reviewMonth(summary.previousMonthKey)">Review and edit {{ summary.previousMonthLabel }}</button>
          </section>
        </div>
      }
    </div>
  `,
})
export class ShellComponent implements OnInit {
  readonly profiles = inject(ProfileService);
  private readonly finance = inject(FinanceService);
  private readonly coach = inject(CoachService);
  private readonly router = inject(Router);
  readonly monthClose = signal<MonthCloseSummary | null>(null);
  readonly monthlyReview = signal<AiReport | null>(null);
  readonly reviewLoading = signal(false);
  readonly reviewError = signal('');
  readonly initial = computed(() => this.profiles.profile()?.name.slice(0, 1).toUpperCase() || 'L');
  readonly isDark = computed(() => {
    const theme = this.profiles.profile()?.theme;
    return theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  });

  ngOnInit(): void {
    void this.loadMonthClose();
  }

  currentMonthLabel(): string {
    return new Date().toLocaleDateString('en-IN', { month: 'long' });
  }

  async closeMonth(): Promise<void> {
    await this.finance.closeMonth();
    this.monthClose.set(null);
  }

  async reviewMonth(month: string): Promise<void> {
    this.monthClose.set(null);
    await this.router.navigate(['/finance'], { queryParams: { month, closeout: 1 } });
  }

  async toggleTheme(): Promise<void> {
    const profile = this.profiles.profile();
    if (!profile) return;
    const nextTheme = this.isDark() ? 'light' : 'dark';
    await this.profiles.save({ ...profile, theme: nextTheme });
  }

  private async loadMonthClose(): Promise<void> {
    const pending = await this.finance.pendingMonthClose();
    this.monthClose.set(pending);
    if (!pending) return;
    this.reviewLoading.set(true);
    try {
      this.monthlyReview.set(await this.coach.ensurePreviousMonthReview());
    } catch (error) {
      this.reviewError.set(
        error instanceof Error
          ? `Monthly review unavailable: ${error.message}`
          : 'Monthly review unavailable.',
      );
    } finally {
      this.reviewLoading.set(false);
    }
  }
}
