import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { FinanceService } from './finance.service';
import { GeminiService } from './gemini.service';
import { CoachFeedback, DailyBudgetPlan } from './models';
import { LifeDatabase } from './db.service';

const COOLDOWN_MS = 60 * 60 * 1000;
const LAST_ATTEMPT_KEY = 'lifeos.dailyBudgetAi.lastAttemptAt';
const LAST_SUCCESS_KEY = 'lifeos.dailyBudgetAi.lastPlan';
const DIRTY_KEY = 'lifeos.dailyBudgetAi.dirty';
const REVISION_KEY = 'lifeos.dailyBudgetAi.revision';

interface StoredPlan {
  plan: DailyBudgetPlan;
  updatedAt: number;
  revision: number;
}

@Injectable({ providedIn: 'root' })
export class DailyBudgetAiService {
  readonly plan = signal<DailyBudgetPlan | null>(this.readPlan()?.plan ?? null);
  readonly updatedAt = signal<number | null>(this.readPlan()?.updatedAt ?? null);
  readonly planning = signal(false);
  readonly error = signal('');

  private readonly finance = inject(FinanceService);
  private readonly gemini = inject(GeminiService);
  private readonly db = inject(LifeDatabase);
  private readonly destroyRef = inject(DestroyRef);
  private inFlight = false;
  private timerId: ReturnType<typeof setInterval> | null = null;

  constructor() {
    this.timerId = setInterval(() => {
      void this.refreshIfEligible();
    }, 60_000);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    window.addEventListener('focus', this.handleFocus);
    this.destroyRef.onDestroy(() => {
      if (this.timerId !== null) clearInterval(this.timerId);
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
      window.removeEventListener('focus', this.handleFocus);
    });
    void this.refreshIfEligible();
  }

  markDirty(): void {
    const revision = this.readRevision() + 1;
    localStorage.setItem(REVISION_KEY, String(revision));
    localStorage.setItem(DIRTY_KEY, 'true');
    void this.refreshIfEligible();
  }

  async refreshIfEligible(): Promise<void> {
    if (this.inFlight || (!this.readDirty() && this.readPlan() !== null)) return;
    const lastAttemptAt = this.readLastAttemptAt();
    if (lastAttemptAt !== null && Date.now() - lastAttemptAt < COOLDOWN_MS) return;

    const revision = this.readRevision();
    this.inFlight = true;
    this.planning.set(true);
    this.error.set('');
    try {
      const snapshot = await this.finance.snapshot();
      const feedback = await this.db.coachFeedback
        .orderBy('createdAt')
        .reverse()
        .limit(6)
        .toArray() as CoachFeedback[];
      localStorage.setItem(LAST_ATTEMPT_KEY, String(Date.now()));
      const maximum = Math.max(
        0,
        snapshot.conservativeDailyLimit - snapshot.todaySpent,
      );
      const plan = await this.gemini.dailyBudgetPlan(
        {
          monthlyIncome: snapshot.monthlyIncome,
          savingsTarget: snapshot.monthlySavingsTarget,
          corpusBalance: snapshot.corpusBalance,
          plannedSavings: snapshot.plannedSavings,
          fixedBillsAndGoalsShortfall: snapshot.savingsShortfall,
          remainingMonth: snapshot.remainingPool,
          remainingDays: snapshot.remainingDays,
          spentToday: snapshot.todaySpent,
          categoryTotals: snapshot.categoryTotals,
          localMaximumToday: maximum,
          userCorrections: feedback.map(({ month, comment }) => ({ month, comment })),
        },
        maximum,
      );
      const safePlan: DailyBudgetPlan = {
        ...plan,
        recommendedToday: Math.max(
          0,
          Math.min(maximum, Number(plan.recommendedToday) || 0),
        ),
        actions: plan.actions.slice(0, 4),
      };
      const updatedAt = Date.now();
      const stored: StoredPlan = { plan: safePlan, updatedAt, revision };
      localStorage.setItem(LAST_SUCCESS_KEY, JSON.stringify(stored));
      this.plan.set(safePlan);
      this.updatedAt.set(updatedAt);
      if (this.readRevision() === revision) {
        localStorage.setItem(DIRTY_KEY, 'false');
      }
    } catch (error) {
      this.error.set(
        error instanceof Error
          ? `AI plan unavailable: ${error.message}`
          : 'AI plan unavailable.',
      );
    } finally {
      this.inFlight = false;
      this.planning.set(false);
    }
  }

  private readonly handleVisibilityChange = (): void => {
    if (document.visibilityState === 'visible') void this.refreshIfEligible();
  };

  private readonly handleFocus = (): void => {
    void this.refreshIfEligible();
  };

  private readLastAttemptAt(): number | null {
    const value = Number(localStorage.getItem(LAST_ATTEMPT_KEY));
    return Number.isFinite(value) && value > 0 ? value : null;
  }

  private readDirty(): boolean {
    return localStorage.getItem(DIRTY_KEY) === 'true';
  }

  private readRevision(): number {
    const value = Number(localStorage.getItem(REVISION_KEY));
    return Number.isFinite(value) && value >= 0 ? value : 0;
  }

  private readPlan(): StoredPlan | null {
    const raw = localStorage.getItem(LAST_SUCCESS_KEY);
    if (!raw) return null;
    try {
      const value = JSON.parse(raw) as Partial<StoredPlan>;
      if (
        !value.plan ||
        !Number.isFinite(value.plan.recommendedToday) ||
        typeof value.plan.rationale !== 'string' ||
        !Array.isArray(value.plan.actions) ||
        !Number.isFinite(value.updatedAt)
      ) {
        return null;
      }
      return {
        plan: value.plan,
        updatedAt: Number(value.updatedAt),
        revision: Number(value.revision) || 0,
      };
    } catch {
      return null;
    }
  }
}
