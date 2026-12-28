import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { BackupService } from '../core/backup.service';
import { GeminiModel, Profile, Theme } from '../core/models';
import { ProfileService } from '../core/profile.service';

@Component({
  selector: 'app-settings',
  imports: [FormsModule],
  template: `
    <section class="page-heading">
      <div><p class="eyebrow">PREFERENCES</p><h1>Settings</h1></div>
    </section>

    @if (draft(); as profile) {
      <form class="settings-form" #form="ngForm" (ngSubmit)="save()">
        <section class="card settings-section">
          <div class="section-heading"><h2>Profile</h2><span>On this device</span></div>
          <div class="two-column">
            <label>Name<input name="name" [(ngModel)]="profile.name" required /></label>
            <label>Currency<input name="currency" [(ngModel)]="profile.currency" required maxlength="5" /></label>
          </div>
          <label>Monthly salary<input name="salary" type="number" min="0" [(ngModel)]="profile.monthlySalary" required /></label>
          <div class="list-heading"><strong>Fixed bills</strong><button type="button" class="text-button" (click)="addBill()">+ Add</button></div>
          @for (bill of profile.fixedBills; track bill.id) {
            <div class="inline-fields">
              <input [name]="'setting-bill-' + bill.id" [(ngModel)]="bill.name" required />
              <input [name]="'setting-bill-amount-' + bill.id" type="number" min="0" [(ngModel)]="bill.amount" required />
              <button type="button" class="icon-button" (click)="removeBill($index)" aria-label="Remove bill">×</button>
            </div>
          }
          <div class="list-heading"><strong>Savings goals</strong><button type="button" class="text-button" (click)="addGoal()">+ Add</button></div>
          @for (goal of profile.savingsGoals; track goal.id) {
            <div class="inline-fields">
              <input [name]="'setting-goal-' + goal.id" [(ngModel)]="goal.name" required />
              <input [name]="'setting-goal-amount-' + goal.id" type="number" min="0" [(ngModel)]="goal.targetAmount" required />
              <button type="button" class="icon-button" (click)="removeGoal($index)" aria-label="Remove goal">×</button>
            </div>
          }
        </section>

        <section class="card settings-section">
          <div class="section-heading"><h2>Daily health</h2></div>
          <div class="three-column">
            <label>Calories<input name="calories" type="number" min="500" [(ngModel)]="profile.calorieTarget" required /></label>
            <label>Protein (g)<input name="protein" type="number" min="1" [(ngModel)]="profile.proteinTarget" required /></label>
            <label>Water (L)<input name="water" type="number" min="0.25" step="0.25" [(ngModel)]="profile.waterTargetLiters" required /></label>
          </div>
        </section>

        <section class="card settings-section">
          <div class="section-heading"><h2>Appearance</h2></div>
          <div class="segmented-control">
            @for (theme of themes; track theme) {
              <label [class.selected]="profile.theme === theme"><input type="radio" name="theme" [value]="theme" [(ngModel)]="profile.theme" />{{ theme }}</label>
            }
          </div>
        </section>

        <section class="card settings-section">
          <div class="section-heading"><h2>Gemini</h2><span>Stored locally</span></div>
          <label>API key<input name="api-key" type="password" [(ngModel)]="profile.geminiApiKey" autocomplete="off" /></label>
          <label>Model
            <select name="model" [(ngModel)]="profile.geminiModel">
              @for (model of models; track model) { <option [value]="model">{{ model }}</option> }
            </select>
          </label>
        </section>

        @if (message()) { <p [class.error-banner]="error()" [class.success-banner]="!error()">{{ message() }}</p> }
        <button class="button primary full-width" [disabled]="form.invalid || saving()">{{ saving() ? 'Saving…' : 'Save settings' }}</button>
      </form>
    }

    <section class="card settings-section backup-section">
      <div class="section-heading"><h2>Local backup</h2><span>JSON</span></div>
      <p>Export every local record or replace local data from a previous LifeOS backup.</p>
      <div class="button-row">
        <button class="button secondary" (click)="exportBackup()">Export all data</button>
        <label class="button secondary file-button">Import JSON backup<input type="file" accept="application/json,.json" (change)="importBackup($event)" /></label>
      </div>
    </section>
  `,
})
export class SettingsComponent implements OnInit {
  private readonly profiles = inject(ProfileService);
  private readonly backup = inject(BackupService);
  private readonly router = inject(Router);
  readonly draft = signal<Profile | null>(null);
  readonly saving = signal(false);
  readonly error = signal(false);
  readonly message = signal('');
  readonly themes: Theme[] = ['light', 'dark', 'system'];
  readonly models: GeminiModel[] = ['gemini-3.5-flash-lite', 'gemini-helium', 'gemini-3.8-flash'];

  ngOnInit(): void {
    void this.load();
  }

  addBill(): void {
    this.draft.update((profile) =>
      profile ? { ...profile, fixedBills: [...profile.fixedBills, { id: crypto.randomUUID(), name: '', amount: 0 }] } : profile,
    );
  }

  removeBill(index: number): void {
    this.draft.update((profile) =>
      profile ? { ...profile, fixedBills: profile.fixedBills.filter((_, i) => i !== index) } : profile,
    );
  }

  addGoal(): void {
    this.draft.update((profile) =>
      profile ? { ...profile, savingsGoals: [...profile.savingsGoals, { id: crypto.randomUUID(), name: '', targetAmount: 0 }] } : profile,
    );
  }

  removeGoal(index: number): void {
    this.draft.update((profile) =>
      profile ? { ...profile, savingsGoals: profile.savingsGoals.filter((_, i) => i !== index) } : profile,
    );
  }

  async save(): Promise<void> {
    const profile = this.draft();
    if (!profile) return;
    this.saving.set(true);
    this.message.set('');
    try {
      await this.profiles.save(profile);
      this.error.set(false);
      this.message.set('Settings saved.');
    } catch (error) {
      this.fail(error, 'Could not save settings.');
    } finally {
      this.saving.set(false);
    }
  }

  async exportBackup(): Promise<void> {
    try {
      await this.backup.download();
      this.error.set(false);
      this.message.set('Backup downloaded.');
    } catch (error) {
      this.fail(error, 'Could not export backup.');
    }
  }

  async importBackup(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (!window.confirm('Replace all current LifeOS data with this backup? This cannot be undone.')) {
      input.value = '';
      return;
    }
    try {
      await this.backup.restore(file);
      const profile = await this.profiles.load();
      this.error.set(false);
      this.message.set('Backup imported.');
      if (profile) {
        this.draft.set(structuredClone(profile));
      } else {
        await this.router.navigateByUrl('/onboarding');
      }
    } catch (error) {
      this.fail(error, 'Could not import backup.');
    } finally {
      input.value = '';
    }
  }

  private async load(): Promise<void> {
    const profile = await this.profiles.load();
    if (profile) this.draft.set(structuredClone(profile));
  }

  private fail(error: unknown, fallback: string): void {
    this.error.set(true);
    this.message.set(error instanceof Error ? error.message : fallback);
  }
}
