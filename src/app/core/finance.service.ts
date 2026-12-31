import { Injectable, inject } from '@angular/core';
import { LifeDatabase } from './db.service';
import { daysInMonth, localDate, monthKey, monthRange } from './date.util';
import { Expense, IncomeEntry, SavingsChecklistItem } from './models';

interface BudgetTransaction {
  amount: number;
  date: string;
}

export interface FinanceSnapshot {
  monthSpendable: number;
  corpusBalance: number;
  remainingPool: number;
  dailyLimit: number;
  conservativeDailyLimit: number;
  extraSavingsPotentialToday: number;
  unusedYesterdayBudget: number;
  monthlySavingsTarget: number;
  recurringSavings: number;
  goalMonthlySavings: number;
  plannedSavings: number;
  savingsShortfall: number;
  todaySpent: number;
  yesterdaySpent: number;
  yesterdayLimit: number;
  overspentYesterday: boolean;
  remainingDays: number;
  expenses: Expense[];
  incomeEntries: IncomeEntry[];
  monthlyIncome: number;
  totalSpent: number;
  categoryTotals: Record<string, number>;
  overspendingDays: number;
  previousMonthLabel: string;
  previousMonthIncome: number;
  previousMonthSpent: number;
  balanceAfterExpenses: number;
  paidCommitments: number;
}

export interface MonthCloseSummary {
  previousMonthKey: string;
  previousMonthLabel: string;
  income: number;
  spent: number;
  expenses: Expense[];
}

@Injectable({ providedIn: 'root' })
export class FinanceService {
  private readonly db = inject(LifeDatabase);

  async snapshot(now = new Date()): Promise<FinanceSnapshot> {
    const profile = await this.db.profile.get('current');
    if (!profile) throw new Error('Complete onboarding before using finance.');

    const [start, end] = monthRange(now);
    const allExpenses = await this.db.expenses.toArray();
    const cardPayments = await this.db.cardPayments.toArray();
    const paidCommitments = (await this.db.savingsChecklist
      .where('month')
      .equals(monthKey(now))
      .and((item) => item.completed)
      .toArray())
      .reduce((sum, item) => sum + Math.max(0, item.targetAmount), 0);
    const incomeEntries = await this.db.incomes.where('month').equals(monthKey(now)).sortBy('createdAt');
    const expenses = allExpenses.filter(
      (expense) => expense.date >= start && expense.date <= end,
    );
    const budgetTransactions: BudgetTransaction[] = [
      ...allExpenses
        .filter((expense) => expense.paymentMethod !== 'Credit Card')
        .map(({ amount, date }) => ({ amount, date })),
      ...allExpenses
        .filter((expense) => expense.paymentMethod === 'Credit Card' && expense.cardPaidAt)
        .map((expense) => ({
          amount: expense.amount,
          date: expense.cardPaidAt!.slice(0, 10),
        })),
      ...cardPayments.map(({ amount, date }) => ({ amount, date })),
    ].filter((transaction) => transaction.date >= start && transaction.date <= end);
    const fixedBills = profile.fixedBills.reduce((sum, bill) => sum + bill.amount, 0);
    const monthlySavingsTarget = Math.max(0, profile.monthlySavingsTarget ?? 0);
    const recurringSavings = profile.savingsGoals.reduce(
      (sum, goal) => sum + Math.max(0, goal.targetAmount),
      0,
    );
    const goalMonthlySavings = (profile.financialGoals ?? []).reduce(
      (sum, goal) =>
        sum +
        Math.max(0, goal.targetAmount - goal.savedAmount) /
          Math.max(1, goal.targetYears * 12),
      0,
    );
    const plannedSavings = recurringSavings + goalMonthlySavings;
    const recordedIncome = incomeEntries.reduce((sum, entry) => sum + entry.amount, 0);
    const hasRecordedSalary = incomeEntries.some((entry) => entry.type === 'Salary');
    const monthlyIncome =
      recordedIncome + (hasRecordedSalary ? 0 : Math.max(0, profile.monthlySalary || 0));
    const previousMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const previousMonthKey = monthKey(previousMonth);
    const [previousStart, previousEnd] = monthRange(previousMonth);
    const previousMonthIncome = (await this.db.incomes
      .where('month')
      .equals(previousMonthKey)
      .toArray())
      .reduce((sum, entry) => sum + entry.amount, 0);
    const previousMonthSpent = allExpenses
      .filter((expense) => expense.date >= previousStart && expense.date <= previousEnd)
      .reduce((sum, expense) => sum + expense.amount, 0);
    const monthSpendable = Math.max(
      0,
      monthlyIncome - paidCommitments,
    );
    const monthSpendingBudget = Math.max(0, monthSpendable - monthlySavingsTarget);
    const throughToday = budgetTransactions
      .filter((transaction) => transaction.date <= localDate(now))
      .reduce((sum, transaction) => sum + transaction.amount, 0);
    const corpusBalance = monthSpendable - throughToday;
    const remainingPool = Math.max(0, monthSpendingBudget - throughToday);
    const remainingDays = Math.max(1, daysInMonth(now) - now.getDate() + 1);
    const dailyLimit = Math.max(0, remainingPool) / remainingDays;
    const conservativeDailyLimit = Math.max(0, dailyLimit) * 0.8;
    const extraSavingsPotentialToday = Math.max(0, dailyLimit - conservativeDailyLimit);
    const today = localDate(now);
    const todaySpent = this.sumOnDate(budgetTransactions, today);
    const yesterdayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    const yesterday = localDate(yesterdayDate);
    const yesterdayLimit =
      yesterdayDate.getMonth() === now.getMonth()
        ? await this.limitForDate(budgetTransactions, monthSpendingBudget, yesterdayDate)
        : 0;
    const yesterdaySpent = this.sumOnDate(budgetTransactions, yesterday);
    const unusedYesterdayBudget = Math.max(0, yesterdayLimit - yesterdaySpent);
    const savingsShortfall = Math.max(
      0,
      fixedBills + plannedSavings + monthlySavingsTarget - monthlyIncome,
    );

    const totalSpent = expenses.reduce((sum, expense) => sum + expense.amount, 0);
    const balanceAfterExpenses = monthlyIncome - totalSpent - paidCommitments;
    const categoryTotals = expenses.reduce<Record<string, number>>((totals, expense) => {
      totals[expense.category] = (totals[expense.category] ?? 0) + expense.amount;
      return totals;
    }, {});

    const expensesByDate = budgetTransactions.reduce<Record<string, number>>((totals, expense) => {
      const date = expense.date;
      totals[date] = (totals[date] ?? 0) + expense.amount;
      return totals;
    }, {});
    let overspendingDays = 0;
    for (let day = 1; day <= now.getDate(); day++) {
      const date = new Date(now.getFullYear(), now.getMonth(), day);
      const limit = await this.limitForDate(budgetTransactions, monthSpendingBudget, date);
      if ((expensesByDate[localDate(date)] ?? 0) > limit) overspendingDays++;
    }

    return {
      monthSpendable,
      corpusBalance,
      remainingPool,
      dailyLimit,
      conservativeDailyLimit,
      extraSavingsPotentialToday,
      unusedYesterdayBudget,
      monthlySavingsTarget,
      recurringSavings,
      goalMonthlySavings,
      plannedSavings,
      savingsShortfall,
      todaySpent,
      yesterdaySpent,
      yesterdayLimit,
      overspentYesterday: yesterdayDate.getMonth() === now.getMonth() && yesterdaySpent > yesterdayLimit,
      remainingDays,
      expenses: expenses.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      incomeEntries,
      monthlyIncome,
      totalSpent,
      categoryTotals,
      overspendingDays,
      previousMonthLabel: previousMonth.toLocaleDateString('en-IN', {
        month: 'long',
        year: 'numeric',
      }),
      previousMonthIncome,
      previousMonthSpent,
      balanceAfterExpenses,
      paidCommitments,
    };
  }

  async addExpense(expense: Omit<Expense, 'id' | 'createdAt'>): Promise<number> {
    if (expense.amount <= 0 || !expense.date) {
      throw new Error('Expense requires a positive amount and date.');
    }
    if (expense.paymentMethod === 'Credit Card' && !expense.cardId) {
      throw new Error('Select a credit card for this expense.');
    }
    return Number(
      await this.db.expenses.add({ ...expense, createdAt: new Date().toISOString() }),
    );
  }

  async pendingMonthClose(now = new Date()): Promise<MonthCloseSummary | null> {
    if (now.getDate() !== 1) return null;
    const currentMonth = monthKey(now);
    const closed = await this.db.monthClosures.get(currentMonth);
    if (closed) return null;
    const previousMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const previousMonthKey = monthKey(previousMonth);
    const [start, end] = monthRange(previousMonth);
    const [expenses, incomes] = await Promise.all([
      this.db.expenses.toArray(),
      this.db.incomes.where('month').equals(previousMonthKey).toArray(),
    ]);
    const previousExpenses = expenses
      .filter((expense) => expense.date >= start && expense.date <= end)
      .sort((a, b) => b.date.localeCompare(a.date));
    return {
      previousMonthKey,
      previousMonthLabel: previousMonth.toLocaleDateString('en-IN', {
        month: 'long',
        year: 'numeric',
      }),
      income: incomes.reduce((sum, income) => sum + income.amount, 0),
      spent: previousExpenses.reduce((sum, expense) => sum + expense.amount, 0),
      expenses: previousExpenses,
    };
  }

  async closeMonth(): Promise<void> {
    const currentMonth = monthKey();
    await this.db.monthClosures.put({
      month: currentMonth,
      closedAt: new Date().toISOString(),
    });
  }

  async updateExpense(id: number, expense: Omit<Expense, 'id' | 'createdAt'>): Promise<void> {
    const existing = await this.db.expenses.get(id);
    if (!existing) throw new Error('Expense not found.');
    if (expense.amount <= 0 || !expense.date) {
      throw new Error('Expense requires a positive amount and date.');
    }
    if (expense.paymentMethod === 'Credit Card' && !expense.cardId) {
      throw new Error('Select a credit card for this expense.');
    }
    await this.db.expenses.update(id, {
      amount: expense.amount,
      category: expense.category,
      paymentMethod: expense.paymentMethod,
      cardId: expense.paymentMethod === 'Credit Card' ? expense.cardId : undefined,
      cardPaidAt:
        expense.paymentMethod === 'Credit Card' &&
        expense.cardId === existing.cardId
          ? existing.cardPaidAt
          : undefined,
      date: expense.date,
      note: expense.note,
    });
  }

  async saveIncome(
    value: Omit<IncomeEntry, 'id' | 'createdAt' | 'updatedAt'>,
    id?: number,
  ): Promise<number> {
    if (!/^\d{4}-\d{2}$/.test(value.month) || value.amount <= 0) {
      throw new Error('Income requires a month and positive amount.');
    }
    const now = new Date().toISOString();
    if (id !== undefined) {
      const updated = await this.db.incomes.update(id, { ...value, updatedAt: now });
      if (!updated) throw new Error('Income entry not found.');
      return id;
    }
    return Number(
      await this.db.incomes.add({
        ...value,
        note: value.note.trim(),
        createdAt: now,
        updatedAt: now,
      }),
    );
  }

  async deleteIncome(id: number): Promise<void> {
    await this.db.incomes.delete(id);
  }

  private async limitForDate(
    expenses: BudgetTransaction[],
    monthSpendable: number,
    date: Date,
  ): Promise<number> {
    const startSpent = expenses
      .filter((expense) => expense.date < localDate(date))
      .reduce((sum, expense) => sum + expense.amount, 0);
    return (monthSpendable - startSpent) / (daysInMonth(date) - date.getDate() + 1);
  }

  private sumOnDate(expenses: BudgetTransaction[], date: string): number {
    return expenses
      .filter((expense) => expense.date === date)
      .reduce((sum, expense) => sum + expense.amount, 0);
  }
}

@Injectable({ providedIn: 'root' })
export class SavingsService {
  private readonly db = inject(LifeDatabase);

  async items(now = new Date()): Promise<SavingsChecklistItem[]> {
    const currentMonth = monthKey(now);
    const profile = await this.db.profile.get('current');
    if (!profile) return [];

    const existing = await this.db.savingsChecklist.where('month').equals(currentMonth).toArray();
    const plannedGoals = [
      ...profile.fixedBills
        .filter((bill) => bill.amount > 0 && bill.name.trim())
        .map((bill) => ({
          id: `plan:bill-${bill.id}`,
          name: bill.name,
          targetAmount: bill.amount,
        })),
      ...profile.savingsGoals,
      ...(profile.financialGoals ?? []).map((goal) => ({
        id: `plan:future-${goal.id}`,
        name: goal.name,
        targetAmount:
          Math.max(0, goal.targetAmount - goal.savedAmount) /
          Math.max(1, goal.targetYears * 12),
      })),
    ].filter((goal) => goal.targetAmount > 0 && goal.name.trim());
    const goalsById = new Map(plannedGoals.map((goal) => [goal.id, goal]));
    const generated = plannedGoals
      .filter((goal) => !existing.some((item) => item.goalId === goal.id))
      .map<SavingsChecklistItem>((goal) => ({
        goalId: goal.id,
        month: currentMonth,
        title: goal.name,
        targetAmount: goal.targetAmount,
        completed: false,
        isAdHoc: false,
        createdAt: new Date().toISOString(),
      }));
    const removedIds = existing
      .filter((item) => !item.isAdHoc && item.goalId && !goalsById.has(item.goalId) && item.id !== undefined)
      .map((item) => item.id!);
    const changed = existing
      .filter((item) => item.goalId && goalsById.has(item.goalId))
      .map((item) => {
        const goal = goalsById.get(item.goalId!)!;
        return item.title === goal.name && item.targetAmount === goal.targetAmount
          ? undefined
          : { key: item.id!, changes: { title: goal.name, targetAmount: goal.targetAmount } };
      })
      .filter((item) => item !== undefined);

    await this.db.transaction('rw', this.db.savingsChecklist, async () => {
      if (generated.length) await this.db.savingsChecklist.bulkAdd(generated);
      if (removedIds.length) await this.db.savingsChecklist.bulkDelete(removedIds);
      await Promise.all(
        changed.map((item) => this.db.savingsChecklist.update(item.key, item.changes)),
      );
    });
    return this.db.savingsChecklist.where('month').equals(currentMonth).sortBy('createdAt');
  }

  async toggle(id: number, completed: boolean): Promise<void> {
    await this.db.savingsChecklist.update(id, {
      completed,
      completedAt: completed ? new Date().toISOString() : undefined,
    });
  }

  async add(title: string, amount: number, now = new Date()): Promise<void> {
    if (!title.trim() || amount < 0) throw new Error('Task name is required.');
    await this.db.savingsChecklist.add({
      month: monthKey(now),
      title: title.trim(),
      targetAmount: amount,
      completed: false,
      isAdHoc: true,
      createdAt: new Date().toISOString(),
    });
  }
}
