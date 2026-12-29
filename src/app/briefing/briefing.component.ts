import { Component, inject, OnInit, signal } from '@angular/core';
import { FinanceService, FinanceSnapshot, SavingsService } from '../core/finance.service';
import { HealthService, HealthSnapshot } from '../core/health.service';
import { SavingsChecklistItem } from '../core/models';
import { ProfileService } from '../core/profile.service';

@Component({
  selector: 'app-briefing',
  template: `
    <section class="briefing-page">
      <div class="page-heading">
        <div><p class="eyebrow">{{ date() }}</p><h1>Morning briefing</h1></div>
      </div>
      @if (snapshot(); as data) {
        <section class="brief-banner" [class.safe]="!data.overspentYesterday">
          <strong>{{ data.overspentYesterday ? 'Yesterday went over plan' : 'Yesterday stayed on track' }}</strong>
          <span>{{ profiles.money(data.yesterdaySpent) }} spent · {{ profiles.money(data.yesterdayLimit) }} allowance</span>
        </section>

        <section class="brief-budget card">
          <span>RECOMMENDED SPEND TODAY</span>
          <strong>{{ profiles.money(recommendedRemaining(data)) }}</strong>
          <div><span>{{ profiles.money(data.remainingPool) }} remaining month</span><span>{{ data.remainingDays }} days</span></div>
        </section>
      }

      <section class="card briefing-section">
        <div class="section-heading"><h2>Pending savings</h2><span>{{ pending().length }}</span></div>
        @for (item of pending(); track item.id) {
          <label class="check-row">
            <input type="checkbox" (change)="complete(item)" />
            <span><strong>{{ item.title }}</strong><small>{{ profiles.money(item.targetAmount) }}</small></span>
          </label>
        } @empty {
          <p class="empty-state">No pending monthly moves.</p>
        }
      </section>

      <section class="card briefing-section">
        <div class="section-heading"><h2>Today's health</h2><span>Targets</span></div>
        <div class="brief-health">
          <div><span>Protein</span><strong>{{ round(health()?.protein ?? 0) }} / {{ profiles.profile()?.proteinTarget }}g</strong><i><b [style.width.%]="healthPercent('protein')"></b></i></div>
          <div><span>Water</span><strong>{{ ((health()?.waterMl ?? 0) / 1000).toFixed(1) }} / {{ profiles.profile()?.waterTargetLiters }}L</strong><i class="blue"><b [style.width.%]="healthPercent('water')"></b></i></div>
        </div>
      </section>
    </section>
  `,
})
export class BriefingComponent implements OnInit {
  readonly profiles = inject(ProfileService);
  private readonly finance = inject(FinanceService);
  private readonly savings = inject(SavingsService);
  private readonly healthService = inject(HealthService);
  readonly snapshot = signal<FinanceSnapshot | null>(null);
  readonly checklist = signal<SavingsChecklistItem[]>([]);
  readonly health = signal<HealthSnapshot | null>(null);

  ngOnInit(): void {
    void this.load();
  }

  date(): string {
    return new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }).toUpperCase();
  }

  pending(): SavingsChecklistItem[] {
    return this.checklist().filter((item) => !item.completed);
  }

  recommendedRemaining(snapshot: FinanceSnapshot): number {
    return Math.max(0, snapshot.conservativeDailyLimit - snapshot.todaySpent);
  }

  healthPercent(type: 'protein' | 'water'): number {
    if (type === 'protein') {
      return Math.min(100, ((this.health()?.protein ?? 0) / (this.profiles.profile()?.proteinTarget ?? 1)) * 100);
    }
    return Math.min(100, ((this.health()?.waterMl ?? 0) / ((this.profiles.profile()?.waterTargetLiters ?? 1) * 1000)) * 100);
  }

  round(value: number): number {
    return Math.round(value);
  }

  async complete(item: SavingsChecklistItem): Promise<void> {
    await this.savings.toggle(item.id!, true);
    this.checklist.set(await this.savings.items());
  }

  private async load(): Promise<void> {
    await this.profiles.load();
    const [snapshot, checklist, health] = await Promise.all([
      this.finance.snapshot(),
      this.savings.items(),
      this.healthService.today(),
    ]);
    this.snapshot.set(snapshot);
    this.checklist.set(checklist);
    this.health.set(health);
  }
}
