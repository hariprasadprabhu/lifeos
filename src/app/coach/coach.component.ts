import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { CoachService } from '../core/coach.service';
import { DailyBudgetAiService } from '../core/daily-budget-ai.service';
import { monthKey } from '../core/date.util';
import { AiReport, CoachFeedback, MonthlyReview } from '../core/models';

@Component({
  selector: 'app-coach',
  imports: [FormsModule],
  template: `
    <section class="coach-hero">
      <div class="assistant-symbol">✦</div>
      <p class="eyebrow">AI COACH</p>
      <h1>Turn a month of data into a better plan.</h1>
      <p>Your spending, savings, protein, water, good decisions, and overspending patterns become a monthly outcome review.</p>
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
          <h2>What went well</h2>
          <ul>@for (item of result.wentWell ?? []; track item) { <li>{{ item }}</li> }</ul>
        </article>
        <article class="card report-section">
          <span class="report-number">02</span>
          <h2>What to improve</h2>
          <ul>@for (item of result.improvements ?? result.leaks; track item) { <li>{{ item }}</li> }</ul>
        </article>
        <article class="card report-section">
          <span class="report-number">03</span>
          <h2>Patterns and next actions</h2>
          <ul>
            @for (item of result.patterns ?? []; track item) { <li>{{ item }}</li> }
            @for (item of result.savingsPlan; track item) { <li>{{ item }}</li> }
            @for (item of result.habitTweaks; track item) { <li>{{ item }}</li> }
          </ul>
        </article>
      </section>

      <section class="card coach-feedback">
        <div class="section-heading"><h2>Correct AI's understanding</h2><span>Long-term context</span></div>
        <p class="muted">Explain what was planned, exceptional, wrong, or important. This context will shape future daily and monthly suggestions.</p>
        <form (ngSubmit)="saveFeedback()">
          <textarea name="coach-feedback" [(ngModel)]="feedbackText" rows="4" required placeholder="The travel spend was a one-time family emergency. I prefer home food and avoid spending on Sundays."></textarea>
          <button class="button primary full-width" [disabled]="feedbackSaving()">{{ feedbackSaving() ? 'Saving…' : 'Save context for future suggestions' }}</button>
        </form>
        @if (feedbackSaved()) { <p class="success-banner">Feedback saved. Future AI suggestions will use it.</p> }
        @if (feedback().length) {
          <div class="saved-feedback">
            <strong>Saved corrections</strong>
            @for (item of feedback(); track item.id) {
              <p>{{ item.comment }}</p>
            }
          </div>
        }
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
  private readonly budgetAi = inject(DailyBudgetAiService);
  private readonly route = inject(ActivatedRoute);
  readonly reportRecord = signal<AiReport | null>(null);
  readonly report = signal<MonthlyReview | null>(null);
  readonly feedback = signal<CoachFeedback[]>([]);
  readonly loading = signal(false);
  readonly feedbackSaving = signal(false);
  readonly feedbackSaved = signal(false);
  readonly error = signal('');
  feedbackText = '';
  selectedMonth = monthKey();

  ngOnInit(): void {
    void this.load();
  }

  async generate(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const [year, month] = this.selectedMonth.split('-').map(Number);
      const report = this.selectedMonth === monthKey()
        ? await this.coach.generate()
        : await this.coach.generateForMonth(
            this.selectedMonth,
            new Date(year, month, 0, 12),
          );
      await this.showReport(report);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Could not generate review.');
    } finally {
      this.loading.set(false);
    }
  }

  async saveFeedback(): Promise<void> {
    const report = this.reportRecord();
    if (!report?.id) return;
    this.feedbackSaving.set(true);
    this.feedbackSaved.set(false);
    this.error.set('');
    try {
      await this.coach.saveFeedback(report.id, report.month, this.feedbackText);
      this.feedbackText = '';
      this.feedback.set(await this.coach.feedbackFor(report.id));
      this.feedbackSaved.set(true);
      this.budgetAi.markDirty();
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Could not save feedback.');
    } finally {
      this.feedbackSaving.set(false);
    }
  }

  private async load(): Promise<void> {
    this.selectedMonth = this.route.snapshot.queryParamMap.get('month') ?? monthKey();
    const latest = await this.coach.latestForMonth(this.selectedMonth);
    if (latest) await this.showReport(latest);
  }

  private async showReport(report: AiReport): Promise<void> {
    this.reportRecord.set(report);
    this.report.set({
      wentWell: report.content.wentWell ?? [],
      improvements: report.content.improvements ?? [],
      patterns: report.content.patterns ?? [],
      leaks: report.content.leaks ?? [],
      savingsPlan: report.content.savingsPlan ?? [],
      habitTweaks: report.content.habitTweaks ?? [],
    });
    if (report.id) this.feedback.set(await this.coach.feedbackFor(report.id));
  }
}
