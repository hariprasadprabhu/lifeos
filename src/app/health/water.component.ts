import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HealthService, HealthSnapshot } from '../core/health.service';
import { ProfileService } from '../core/profile.service';
import { WaterReminderService } from '../core/water-reminder.service';

@Component({
  selector: 'app-water',
  imports: [RouterLink],
  template: `
    <section class="water-page">
      <div class="section-heading"><a routerLink="/health" class="back-link">‹ Health</a><span>Today</span></div>
      <div class="water-hero">
        <div class="progress-ring water-ring" [style.background]="ring()">
          <div><strong>{{ ((snapshot()?.waterMl ?? 0) / 1000).toFixed(1) }}L</strong><span>of {{ profiles.profile()?.waterTargetLiters }}L</span></div>
        </div>
        <p class="eyebrow">HYDRATION</p>
        <h1>{{ message() }}</h1>
        <div class="water-actions">
          <button class="button secondary" (click)="add(250)" [disabled]="adding()">+ 250ml</button>
          <button class="button primary" (click)="add(500)" [disabled]="adding()">+ 500ml</button>
        </div>
      </div>
      <div class="card shortcut-card">
        <span class="assistant-symbol">↗</span>
        <div><strong>Apple Shortcut ready</strong><p>Open <code>/water</code> for one-tap hydration logging.</p></div>
      </div>
      <div class="card reminder-card">
        <div>
          <strong>90-minute water reminders</strong>
          <p>
            @if (reminders.enabled()) {
              {{ reminderStatus() }}
            } @else {
              Get a native notification every 1.5 hours.
            }
          </p>
          <small>Keep LifeOS open or running in the background.</small>
        </div>
        <button
          class="button compact"
          [class.primary]="!reminders.enabled()"
          [class.secondary]="reminders.enabled()"
          (click)="toggleReminders()"
          [disabled]="!reminders.supported()"
        >
          {{ reminders.enabled() ? 'Turn off' : 'Enable' }}
        </button>
      </div>
      @if (reminders.error()) {
        <p class="error-banner" role="status">{{ reminders.error() }}</p>
      }
    </section>
  `,
})
export class WaterComponent implements OnInit {
  readonly profiles = inject(ProfileService);
  readonly reminders = inject(WaterReminderService);
  private readonly health = inject(HealthService);
  readonly snapshot = signal<HealthSnapshot | null>(null);
  readonly adding = signal(false);

  ngOnInit(): void {
    void this.load();
  }

  progress(): number {
    const target = (this.profiles.profile()?.waterTargetLiters ?? 1) * 1000;
    return Math.min(100, Math.round(((this.snapshot()?.waterMl ?? 0) / target) * 100));
  }

  ring(): string {
    return `conic-gradient(#48a9ff ${this.progress()}%, var(--track) 0)`;
  }

  message(): string {
    return this.progress() >= 100 ? 'Daily goal complete' : this.progress() >= 50 ? 'Keep the flow going' : 'A sip moves the day';
  }

  reminderStatus(): string {
    const nextAt = this.reminders.nextReminderAt();
    if (nextAt === null) return 'Reminders are enabled.';
    return `Next reminder at ${new Date(nextAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`;
  }

  async toggleReminders(): Promise<void> {
    if (this.reminders.enabled()) {
      this.reminders.disable();
      return;
    }
    await this.reminders.enable();
  }

  async add(amountMl: 250 | 500): Promise<void> {
    this.adding.set(true);
    await this.health.addWater(amountMl);
    await this.load();
    this.adding.set(false);
  }

  private async load(): Promise<void> {
    await this.profiles.load();
    this.snapshot.set(await this.health.today());
  }
}
