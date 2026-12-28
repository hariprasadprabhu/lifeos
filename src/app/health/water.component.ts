import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HealthService, HealthSnapshot } from '../core/health.service';
import { ProfileService } from '../core/profile.service';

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
    </section>
  `,
})
export class WaterComponent implements OnInit {
  readonly profiles = inject(ProfileService);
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
