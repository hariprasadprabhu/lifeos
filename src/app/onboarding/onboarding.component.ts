import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ProfileService } from '../core/profile.service';
import { GeminiModel, Profile } from '../core/models';
import { FinanceService } from '../core/finance.service';
import { monthKey } from '../core/date.util';

@Component({
  selector: 'app-onboarding',
  imports: [FormsModule],
  template: `
    <main class="onboarding">
      <section class="onboarding-panel">
        <div class="brand-mark" aria-label="LifeOS">♥</div>
        <p class="eyebrow">LIFEOS SETUP</p>
        <h1>{{ headings[step()] }}</h1>
        <p class="muted">{{ descriptions[step()] }}</p>
        <div class="step-track">
          @for (item of headings; track item; let i = $index) {
            <span [class.active]="i <= step()"></span>
          }
        </div>

        <form #form="ngForm" (ngSubmit)="next()">
          @switch (step()) {
            @case (0) {
              <label>
                What should LifeOS call you?
                <input name="name" [(ngModel)]="draft.name" required autocomplete="given-name" placeholder="Your name" />
              </label>
              <label>
                Currency symbol
                <input name="currency" [(ngModel)]="draft.currency" required maxlength="5" placeholder="₹" />
              </label>
              <label>
                Monthly salary
                <input name="salary" type="number" [(ngModel)]="draft.monthlySalary" required min="0" inputmode="decimal" />
              </label>
            }
            @case (1) {
              <label>Monthly savings target
                <input name="monthly-savings-target" type="number" min="0" step="100" [(ngModel)]="draft.monthlySavingsTarget" inputmode="decimal" />
              </label>
              <div class="list-heading">
                <strong>Fixed monthly bills</strong>
                <button type="button" class="text-button" (click)="addBill()">+ Add bill</button>
              </div>
              @for (bill of draft.fixedBills; track $index) {
                <div class="inline-fields">
                  <input [name]="'bill-name-' + $index" [(ngModel)]="bill.name" required placeholder="Rent" />
                  <input [name]="'bill-amount-' + $index" type="number" [(ngModel)]="bill.amount" required min="0" inputmode="decimal" />
                  <button type="button" class="icon-button" (click)="removeBill($index)" aria-label="Remove bill">×</button>
                </div>
              }
              <div class="list-heading space-top">
                <strong>Savings and investments</strong>
                <button type="button" class="text-button" (click)="addGoal()">+ Add goal</button>
              </div>
              @for (goal of draft.savingsGoals; track $index) {
                <div class="inline-fields">
                  <input [name]="'goal-name-' + $index" [(ngModel)]="goal.name" required placeholder="Nifty 50 SIP" />
                  <input [name]="'goal-amount-' + $index" type="number" [(ngModel)]="goal.targetAmount" required min="0" inputmode="decimal" />
                  <button type="button" class="icon-button" (click)="removeGoal($index)" aria-label="Remove goal">×</button>
                </div>
              }
            }
            @case (2) {
              <div class="two-column">
                <label>Daily calories
                  <input name="calories" type="number" [(ngModel)]="draft.calorieTarget" required min="500" inputmode="numeric" />
                </label>
                <label>Protein (g)
                  <input name="protein" type="number" [(ngModel)]="draft.proteinTarget" required min="1" inputmode="numeric" />
                </label>
              </div>
              <label>Daily water (liters)
                <input name="water" type="number" step="0.25" [(ngModel)]="draft.waterTargetLiters" required min="0.25" inputmode="decimal" />
              </label>
              <div class="target-preview">
                <span>Daily targets</span>
                <strong>{{ draft.calorieTarget }} kcal · {{ draft.proteinTarget }}g protein · {{ draft.waterTargetLiters }}L water</strong>
              </div>
            }
            @case (3) {
              <div class="privacy-card">
                <strong>Your key stays on this device.</strong>
                <p>LifeOS sends it only with requests made directly to Gemini.</p>
              </div>
              <label>Gemini API key <span class="muted">(optional)</span>
                <input name="api-key" type="password" [(ngModel)]="draft.geminiApiKey" autocomplete="off" placeholder="Paste your API key" />
              </label>
              <label>Gemini model
                <select name="model" [(ngModel)]="draft.geminiModel">
                  @for (model of models; track model) {
                    <option [value]="model">{{ model }}</option>
                  }
                </select>
              </label>
            }
          }

          @if (error()) {
            <p class="error-banner">{{ error() }}</p>
          }

          <div class="button-row">
            @if (step() > 0) {
              <button type="button" class="button secondary" (click)="back()">Back</button>
            }
            <button class="button primary" type="submit" [disabled]="form.invalid || saving()">
              {{ saving() ? 'Saving…' : step() === headings.length - 1 ? 'Open LifeOS' : 'Continue' }}
            </button>
          </div>
        </form>
      </section>
    </main>
  `,
})
export class OnboardingComponent {
  private readonly profiles = inject(ProfileService);
  private readonly finance = inject(FinanceService);
  private readonly router = inject(Router);
  readonly step = signal(0);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly headings = ['Meet your daily operating system', 'Plan the fixed pieces', 'Set health baselines', 'Connect your AI coach'];
  readonly descriptions = [
    'Start with the basics. Everything stays in this phone.',
    'Declare bills and goals before LifeOS calculates your spendable pool.',
    'Use sustainable targets. Adjust them anytime in Settings.',
    'Add a key now or later. Offline tracking works without AI.',
  ];
  readonly models: GeminiModel[] = [
    'gemini-3.5-flash-lite',
    'gemini-helium',
    'gemini-3.8-flash',
  ];
  draft: Profile = {
    id: 'current',
    name: '',
    currency: '₹',
    monthlySalary: 0,
    fixedBills: [{ id: crypto.randomUUID(), name: 'Rent', amount: 0 }, { id: crypto.randomUUID(), name: 'Utilities', amount: 0 }],
    savingsGoals: [{ id: crypto.randomUUID(), name: 'Emergency Fund', targetAmount: 0 }],
    monthlySavingsTarget: 0,
    financialGoals: [],
    calorieTarget: 2200,
    proteinTarget: 100,
    waterTargetLiters: 2.5,
    geminiApiKey: '',
    geminiModel: 'gemini-3.5-flash-lite',
    theme: 'system',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  addBill(): void {
    this.draft.fixedBills.push({ id: crypto.randomUUID(), name: '', amount: 0 });
  }

  removeBill(index: number): void {
    this.draft.fixedBills.splice(index, 1);
  }

  addGoal(): void {
    this.draft.savingsGoals.push({ id: crypto.randomUUID(), name: '', targetAmount: 0 });
  }

  removeGoal(index: number): void {
    this.draft.savingsGoals.splice(index, 1);
  }

  back(): void {
    this.step.update((step) => Math.max(0, step - 1));
  }

  async next(): Promise<void> {
    if (this.step() < this.headings.length - 1) {
      this.step.update((step) => step + 1);
      return;
    }
    this.saving.set(true);
    this.error.set('');
    try {
      await this.profiles.save(this.draft);
      if (this.draft.monthlySalary > 0) {
        await this.finance.saveIncome({
          month: monthKey(),
          type: 'Salary',
          amount: this.draft.monthlySalary,
          note: 'Starting salary',
        });
      }
      await this.router.navigateByUrl('/home');
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Could not save your profile.');
      this.saving.set(false);
    }
  }
}
