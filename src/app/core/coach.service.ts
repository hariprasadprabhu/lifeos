import { Injectable, inject } from '@angular/core';
import { LifeDatabase } from './db.service';
import { monthKey } from './date.util';
import { FinanceService, SavingsService } from './finance.service';
import { GeminiService } from './gemini.service';
import { HealthService } from './health.service';
import { AiReport, MonthlyReview } from './models';

@Injectable({ providedIn: 'root' })
export class CoachService {
  private readonly db = inject(LifeDatabase);
  private readonly finance = inject(FinanceService);
  private readonly savings = inject(SavingsService);
  private readonly health = inject(HealthService);
  private readonly gemini = inject(GeminiService);

  latest(): Promise<AiReport | undefined> {
    return this.db.aiReports.where('month').equals(monthKey()).reverse().first();
  }

  async generate(): Promise<MonthlyReview> {
    const [finance, savings, consistency] = await Promise.all([
      this.finance.snapshot(),
      this.savings.items(),
      this.health.monthlyConsistency(),
    ]);
    const summary = {
      month: monthKey(),
      spendingByCategory: finance.categoryTotals,
      remainingBudget: Math.round(finance.remainingPool),
      overspendingDays: finance.overspendingDays,
      missedSavingsItems: savings
        .filter((item) => !item.completed)
        .map(({ title, targetAmount }) => ({ title, targetAmount })),
      averageProteinConsistencyPercent: consistency.protein,
      averageWaterConsistencyPercent: consistency.water,
    };
    const report = await this.gemini.monthlyReview(summary);
    await this.db.aiReports.put({
      type: 'monthly-review',
      month: monthKey(),
      content: report,
      createdAt: new Date().toISOString(),
    });
    return report;
  }
}
