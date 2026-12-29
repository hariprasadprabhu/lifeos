import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HealthService, HealthSnapshot } from '../core/health.service';
import { Meal } from '../core/models';
import { ProfileService } from '../core/profile.service';

@Component({
  selector: 'app-health',
  imports: [FormsModule, RouterLink],
  template: `
    <section class="page-heading">
      <div><p class="eyebrow">HEALTH</p><h1>Fuel today</h1></div>
      <a class="button secondary compact" routerLink="/water">Water log</a>
    </section>

    <section class="health-summary card">
      <div class="health-ring-wrap">
        <div class="progress-ring large" [style.background]="ring(calorieProgress())">
          <div><strong>{{ calorieProgress() }}%</strong><span>calories</span></div>
        </div>
        <div class="health-total"><strong>{{ round(snapshot()?.calories ?? 0) }}</strong><span>/ {{ profiles.profile()?.calorieTarget }} kcal</span></div>
      </div>
      <div class="macro-grid">
        <div><span>Protein</span><strong>{{ round(snapshot()?.protein ?? 0) }}g</strong><small>of {{ profiles.profile()?.proteinTarget }}g</small></div>
        <div><span>Calories left</span><strong>{{ remainingCalories() }}</strong><small>today</small></div>
        <div><span>Water</span><strong>{{ (snapshot()?.waterMl ?? 0) / 1000 }}L</strong><small>of {{ profiles.profile()?.waterTargetLiters }}L</small></div>
      </div>
    </section>

    <section class="section-block card meal-entry">
      <div class="assistant-symbol">✦</div>
      <h2>Tell me what you ate</h2>
      <p class="muted">Write portions, size, and cooking fat for an accurate Indian-food estimate.</p>
      <form (ngSubmit)="logMeal()">
        <textarea name="meal" [(ngModel)]="mealText" required rows="4" placeholder="2 medium wheat rotis with 1 tsp ghee, 1 katori dal tadka, 150g cooked rice, 1 katori aloo gobi"></textarea>
        <button class="button primary full-width" [disabled]="analyzing()">{{ analyzing() ? 'Estimating…' : 'Analyze meal' }}</button>
      </form>
      <div class="meal-guidelines">
        <strong>For better accuracy</strong>
        <ul>
          <li>Give item counts or cooked grams, not only food names.</li>
          <li>State medium bowl, cup, katori, ladle, or piece size.</li>
          <li>Mention oil, ghee, butter, sugar, chutney, pickle, curd, and drinks.</li>
          <li>Say homemade, restaurant, fried, baked, shallow-fried, or deep-fried.</li>
        </ul>
      </div>
    </section>

    @if (error()) { <p class="error-banner">{{ error() }}</p> }
    @if (latestSuggestion()) {
      <section class="tip-box suggestion"><span>Next meal</span>{{ latestSuggestion() }}</section>
    }

    <section class="section-block">
      <div class="section-heading"><h2>Today's meals</h2><button class="text-button" (click)="addWater(250)">+ 250ml water</button></div>
      <div class="card meal-list">
        @for (meal of snapshot()?.meals ?? []; track meal.id) {
          <article class="meal-row">
            <div>
              <strong>{{ meal.description }}</strong>
              <small>{{ timeLabel(meal.createdAt) }}</small>
              @if (meal.estimationNotes) {
                <small class="estimate-note">{{ meal.estimationNotes }}</small>
              }
            </div>
            <div class="meal-actions">
              <div class="macro-pill">{{ round(meal.nutrition.calories) }} kcal · {{ round(meal.nutrition.protein) }}g P</div>
              <button class="icon-button meal-delete" (click)="removeMeal(meal)" aria-label="Delete meal">×</button>
            </div>
          </article>
        } @empty {
          <p class="empty-state">Log your first meal to see nutrition here.</p>
        }
      </div>
    </section>
  `,
})
export class HealthComponent implements OnInit {
  readonly profiles = inject(ProfileService);
  private readonly health = inject(HealthService);
  readonly snapshot = signal<HealthSnapshot | null>(null);
  readonly analyzing = signal(false);
  readonly error = signal('');
  readonly latestSuggestion = signal('');
  mealText = '';

  ngOnInit(): void {
    void this.load();
  }

  calorieProgress(): number {
    const target = this.profiles.profile()?.calorieTarget ?? 1;
    return Math.min(100, Math.round(((this.snapshot()?.calories ?? 0) / target) * 100));
  }

  remainingCalories(): number {
    return Math.max(0, Math.round((this.profiles.profile()?.calorieTarget ?? 0) - (this.snapshot()?.calories ?? 0)));
  }

  async logMeal(): Promise<void> {
    this.analyzing.set(true);
    this.error.set('');
    try {
      const meal = await this.health.logMeal(this.mealText);
      this.mealText = '';
      this.latestSuggestion.set(meal.nextMealSuggestion);
      await this.load();
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Could not analyze meal.');
    } finally {
      this.analyzing.set(false);
    }
  }

  async addWater(amountMl: 250 | 500): Promise<void> {
    await this.health.addWater(amountMl);
    await this.load();
  }

  async removeMeal(meal: Meal): Promise<void> {
    if (meal.id === undefined || !window.confirm(`Delete this meal?

${meal.description}`)) return;
    this.error.set('');
    try {
      await this.health.removeMeal(meal.id);
      await this.load();
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Could not delete meal.');
    }
  }

  ring(progress: number): string {
    return `conic-gradient(var(--accent) ${progress}%, var(--track) 0)`;
  }

  round(value: number): number {
    return Math.round(value);
  }

  timeLabel(value: string): string {
    return new Date(value).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  }

  private async load(): Promise<void> {
    await this.profiles.load();
    this.snapshot.set(await this.health.today());
  }
}
