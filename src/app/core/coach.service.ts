import { Injectable, inject } from '@angular/core';
import { LifeDatabase } from './db.service';
import { monthKey } from './date.util';
import { FinanceService, SavingsService } from './finance.service';
import { GeminiService } from './gemini.service';
import { HealthService } from './health.service';
import { AiReport, CoachFeedback, MonthlyDecisionSnapshot, MonthlyReview } from './models';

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

  latestForMonth(month: string): Promise<AiReport | undefined> {
    return this.db.aiReports.where('month').equals(month).reverse().first();
  }

  async ensurePreviousMonthReview(): Promise<AiReport | null> {
    const previous = new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1);
    const month = monthKey(previous);
    const existing = await this.latestForMonth(month);
    return existing ?? this.generateForMonth(month, new Date(previous.getFullYear(), previous.getMonth() + 1, 0, 12));
  }

  async generate(): Promise<AiReport> {
    return this.generateForMonth(monthKey(), new Date());
  }

  async generateForMonth(month: string, reference: Date): Promise<AiReport> {
    const [finance, savings, consistency] = await Promise.all([
      this.finance.snapshot(reference),
      this.savings.items(reference),
      this.health.monthlyConsistency(reference),
    ]);
    const recentFeedback = await this.recentFeedback();
    const completedSavings = savings
      .filter((item) => item.completed)
      .reduce((sum, item) => sum + item.targetAmount, 0);
    const missedSavings = savings
      .filter((item) => !item.completed)
      .reduce((sum, item) => sum + item.targetAmount, 0);
    const snapshot: MonthlyDecisionSnapshot = {
      income: finance.monthlyIncome,
      spent: finance.totalSpent,
      corpusBalance: finance.corpusBalance,
      savingsFloor: finance.monthlySavingsTarget,
      overspendingDays: finance.overspendingDays,
      spendingByCategory: finance.categoryTotals,
      completedSavings,
      missedSavings,
    };
    const summary = {
      month,
      spendingByCategory: finance.categoryTotals,
      remainingBudget: Math.round(finance.remainingPool),
      monthlySavingsTarget: Math.round(finance.monthlySavingsTarget),
      corpusBalance: Math.round(finance.corpusBalance),
      plannedMonthlySavings: Math.round(finance.plannedSavings),
      recommendedDailySpend: Math.round(
        Math.max(0, finance.conservativeDailyLimit - finance.todaySpent),
      ),
      unusedYesterdayBudget: Math.round(finance.unusedYesterdayBudget),
      overspendingDays: finance.overspendingDays,
      missedSavingsItems: savings
        .filter((item) => !item.completed)
        .map(({ title, targetAmount }) => ({ title, targetAmount })),
      averageProteinConsistencyPercent: consistency.protein,
      averageWaterConsistencyPercent: consistency.water,
    };
    const report = await this.gemini.monthlyReview(summary, recentFeedback);
    const id = await this.db.aiReports.add({
      type: 'monthly-review',
      month,
      content: report,
      snapshot,
      createdAt: new Date().toISOString(),
    });
    return (await this.db.aiReports.get(id))!;
  }

  async saveFeedback(reportId: number, month: string, comment: string): Promise<void> {
    const text = comment.trim();
    if (!text) throw new Error('Add your feedback before saving.');
    if (!(await this.db.aiReports.get(reportId))) {
      throw new Error('The review no longer exists.');
    }
    await this.db.coachFeedback.add({
      reportId,
      month,
      comment: text,
      createdAt: new Date().toISOString(),
    });
  }

  async feedbackFor(reportId: number): Promise<CoachFeedback[]> {
    return this.db.coachFeedback
      .where('reportId')
      .equals(reportId)
      .reverse()
      .toArray();
  }

  async recentFeedback(): Promise<CoachFeedback[]> {
    return this.db.coachFeedback
      .orderBy('createdAt')
      .reverse()
      .limit(6)
      .toArray();
  }
}
