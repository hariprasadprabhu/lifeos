import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ProfileService } from '../core/profile.service';
import { FinanceService, FinanceSnapshot, SavingsService } from '../core/finance.service';
import { HealthService, HealthSnapshot } from '../core/health.service';
import { CardBalance, SavingsChecklistItem } from '../core/models';
import { CardsService } from '../core/cards.service';

@Component({
  selector: 'app-home',
  imports: [FormsModule, RouterLink],
  template: `
    <section class="hero-row">
      <div>
        <p class="eyebrow">{{ greeting() }}</p>
        <h1>{{ profiles.profile()?.name || 'Your day' }}</h1>
        <p class="muted">Keep today light. Keep the month on track.</p>
      </div>
      <a routerLink="/briefing" class="button secondary compact">Morning brief</a>
    </section>

    @if (dueCardCount()) {
      <a routerLink="/cards" class="card card-alert">
        <div><strong>Card payment pending</strong><span>{{ dueCardCount() }} {{ dueCardCount() === 1 ? 'card' : 'cards' }} · tracked separately until paid</span></div>
        <strong class="negative-amount">{{ profiles.money(-totalCardDue()) }}</strong>
      </a>
    }

    @if (loading()) {
      <div class="skeleton-grid"><div class="skeleton"></div><div class="skeleton"></div></div>
    } @else if (error()) {
      <p class="error-banner">{{ error() }}</p>
    } @else {
      <section class="budget-card card">
        <div class="card-label-row">
          <span>MONEY LEFT THIS MONTH</span>
          <span class="pill" [class.danger]="balanceAfterExpenses() < 0">{{ balanceAfterExpenses() < 0 ? 'Over budget' : 'After expenses' }}</span>
        </div>
        <div class="budget-main">
          <strong>{{ profiles.money(balanceAfterExpenses()) }}</strong>
        </div>
        <div class="home-budget-breakdown">
          <div><span>Income</span><strong>{{ profiles.money(snapshot()!.monthlyIncome) }}</strong></div>
          <div><span>Spent + paid</span><strong>{{ profiles.money(snapshot()!.totalSpent + snapshot()!.paidCommitments) }}</strong></div>
          <div><span>Safe today</span><strong>{{ profiles.money(availableToday()) }}</strong></div>
        </div>
        <p class="budget-period-note">{{ snapshot()!.remainingDays }} days left · savings target protected from daily spending</p>
      </section>

      @if (snapshot()!.unusedYesterdayBudget > 0) {
        <section class="tip-box savings-nudge">
          <span>Extra saving opportunity</span>
          You did not use {{ profiles.money(snapshot()!.unusedYesterdayBudget) }} yesterday. Move it to savings.
        </section>
      }

      <section class="section-block">
        <div class="section-heading">
          <h2>Today at a glance</h2>
          <a routerLink="/health">Open health</a>
        </div>
        <div class="metric-grid">
          <a routerLink="/health" class="metric-card card">
            <div class="progress-ring" [style.background]="ring(healthProgress())">
              <div><strong>{{ healthProgress() }}%</strong><span>protein</span></div>
            </div>
            <div><span class="muted">Protein</span><strong>{{ round(health()!.protein) }} / {{ profiles.profile()?.proteinTarget }}g</strong></div>
          </a>
          <a routerLink="/water" class="metric-card card">
            <div class="progress-ring blue" [style.background]="ring(waterProgress())">
              <div><strong>{{ waterProgress() }}%</strong><span>water</span></div>
            </div>
            <div><span class="muted">Water</span><strong>{{ (health()!.waterMl / 1000).toFixed(1) }} / {{ profiles.profile()?.waterTargetLiters }}L</strong></div>
          </a>
        </div>
      </section>

      <section class="section-block">
        <div class="section-heading">
          <h2>Upcoming bills and investments</h2>
          <a routerLink="/finance">Manage</a>
        </div>
        <div class="card checklist-card">
          <div class="progress-copy">
            <span>{{ doneCount() }} of {{ checklist().length }} complete</span>
            <strong>{{ checklistProgress() }}%</strong>
          </div>
          <div class="progress-bar"><i [style.width.%]="checklistProgress()"></i></div>
          @for (item of pendingItems(); track item.id) {
            <label class="check-row">
              <input type="checkbox" [checked]="item.completed" (change)="markDone(item, $event)" />
              <span>
                <strong>{{ item.title }}</strong>
                <small>{{ item.goalId?.startsWith('plan:bill-') ? 'Fixed bill' : 'Investment' }} · {{ profiles.money(item.targetAmount) }}</small>
              </span>
            </label>
          } @empty {
            <p class="empty-state">All monthly moves complete.</p>
          }
        </div>
      </section>
    }
  `,
})
export class HomeComponent implements OnInit {
  readonly profiles = inject(ProfileService);
  private readonly finance = inject(FinanceService);
  private readonly savings = inject(SavingsService);
  private readonly healthService = inject(HealthService);
  private readonly cards = inject(CardsService);
  readonly snapshot = signal<FinanceSnapshot | null>(null);
  readonly health = signal<HealthSnapshot | null>(null);
  readonly checklist = signal<SavingsChecklistItem[]>([]);
  readonly cardBalances = signal<CardBalance[]>([]);
  readonly loading = signal(true);
  readonly error = signal('');
  ngOnInit(): void {
    void this.load();
  }

  greeting(): string {
    const hour = new Date().getHours();
    return hour < 12 ? 'GOOD MORNING' : hour < 18 ? 'GOOD AFTERNOON' : 'GOOD EVENING';
  }

  availableToday(): number {
    const data = this.snapshot();
    return data ? Math.max(0, data.conservativeDailyLimit - data.todaySpent) : 0;
  }

  balanceAfterExpenses(): number {
    return this.snapshot()?.balanceAfterExpenses ?? 0;
  }

  healthProgress(): number {
    const target = this.profiles.profile()?.proteinTarget ?? 1;
    return Math.min(100, Math.round(((this.health()?.protein ?? 0) / target) * 100));
  }

  waterProgress(): number {
    const target = (this.profiles.profile()?.waterTargetLiters ?? 1) * 1000;
    return Math.min(100, Math.round(((this.health()?.waterMl ?? 0) / target) * 100));
  }

  doneCount(): number {
    return this.checklist().filter((item) => item.completed).length;
  }

  checklistProgress(): number {
    const items = this.checklist();
    return items.length ? Math.round((this.doneCount() / items.length) * 100) : 100;
  }

  pendingItems(): SavingsChecklistItem[] {
    return this.checklist().filter((item) => !item.completed);
  }

  totalCardDue(): number {
    return this.cardBalances().reduce((sum, balance) => sum + balance.outstanding, 0);
  }

  dueCardCount(): number {
    return this.cardBalances().filter((balance) => balance.outstanding > 0).length;
  }

  ring(progress: number): string {
    return `conic-gradient(var(--accent) ${progress}%, var(--track) 0)`;
  }

  round(value: number): number {
    return Math.round(value);
  }

  async markDone(item: SavingsChecklistItem, event: Event): Promise<void> {
    const checked = (event.target as HTMLInputElement).checked;
    await this.savings.toggle(item.id!, checked);
    await this.load();
  }

  private async load(): Promise<void> {
    try {
      await this.profiles.load();
      const [finance, health, checklist, cardBalances] = await Promise.all([
        this.finance.snapshot(),
        this.healthService.today(),
        this.savings.items(),
        this.cards.balances(),
      ]);
      this.snapshot.set(finance);
      this.health.set(health);
      this.checklist.set(checklist);
      this.cardBalances.set(cardBalances);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Could not load dashboard.');
    } finally {
      this.loading.set(false);
    }
  }
}
