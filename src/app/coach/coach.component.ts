import { Component, inject, OnInit, signal } from '@angular/core';
import { CoachService } from '../core/coach.service';
import { MonthlyReview } from '../core/models';

@Component({
  selector: 'app-coach',
  template: `
    <section class="coach-hero">
      <div class="assistant-symbol">✦</div>
      <p class="eyebrow">AI COACH</p>
      <h1>Turn a month of data into a better plan.</h1>
      <p>Your spending, savings, protein, and water patterns become three focused action lists.</p>
      <button class="button primary" (click)="generate()" [disabled]="loading()">
        {{ loading() ? 'Reviewing…' : report() ? 'Regenerate monthly review' : 'Generate monthly review' }}
      </button>
      <small>Only aggregated totals are sent. No account numbers.</small>
    </section>

    @if (error()) { <p class="error-banner">{{ error() }}</p> }
    @if (report(); as result) {
      <section class="coach-report">
        <article class="card report-section">
          <span class="report-number">01</span>
          <h2>Where you leaked money</h2>
          <ul>@for (item of result.leaks; track item) { <li>{{ item }}</li> }</ul>
        </article>
        <article class="card report-section">
          <span class="report-number">02</span>
          <h2>Next month's savings plan</h2>
          <ul>@for (item of result.savingsPlan; track item) { <li>{{ item }}</li> }</ul>
        </article>
        <article class="card report-section">
          <span class="report-number">03</span>
          <h2>Lifestyle and health habit tweaks</h2>
          <ul>@for (item of result.habitTweaks; track item) { <li>{{ item }}</li> }</ul>
        </article>
      </section>
    } @else if (!loading()) {
      <div class="card coach-empty">
        <strong>No report yet</strong>
        <p>Generate your first review after logging a few expenses, meals, and monthly investments.</p>
      </div>
    }
  `,
})
export class CoachComponent implements OnInit {
  private readonly coach = inject(CoachService);
  readonly report = signal<MonthlyReview | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');

  ngOnInit(): void {
    void this.load();
  }

  async generate(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      this.report.set(await this.coach.generate());
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Could not generate review.');
    } finally {
      this.loading.set(false);
    }
  }

  private async load(): Promise<void> {
    const latest = await this.coach.latest();
    if (latest) this.report.set(latest.content);
  }
}
