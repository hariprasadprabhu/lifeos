import { Injectable } from '@angular/core';
import Dexie, { Table } from 'dexie';
import {
  AiReport,
  BackupData,
  CreditCard,
  CardPayment,
  CoachFeedback,
  Expense,
  IncomeEntry,
  MonthClose,
  Meal,
  Profile,
  SavingsChecklistItem,
  WaterLog,
} from './models';

@Injectable({ providedIn: 'root' })
export class LifeDatabase extends Dexie {
  readonly profile!: Table<Profile, string>;
  readonly expenses!: Table<Expense, number>;
  readonly incomes!: Table<IncomeEntry, number>;
  readonly monthClosures!: Table<MonthClose, string>;
  readonly savingsChecklist!: Table<SavingsChecklistItem, number>;
  readonly creditCards!: Table<CreditCard, number>;
  readonly cardPayments!: Table<CardPayment, number>;
  readonly meals!: Table<Meal, number>;
  readonly waterLogs!: Table<WaterLog, number>;
  readonly aiReports!: Table<AiReport, number>;
  readonly coachFeedback!: Table<CoachFeedback, number>;

  constructor() {
    super('lifeos');
    this.version(1).stores({
      profile: 'id, updatedAt',
      expenses: '++id, date, category, cardId, createdAt',
      savingsChecklist: '++id, month, completed, goalId, createdAt',
      creditCards: '++id, name, createdAt',
      meals: '++id, date, createdAt',
      waterLogs: '++id, date, createdAt',
      aiReports: '++id, type, month, createdAt',
    });
    this.version(2).stores({
      incomes: '++id, month, type, createdAt, updatedAt',
    });
    this.version(3).upgrade(async (transaction) => {
      const profiles = (await transaction.table('profile').toArray()) as Profile[];
      const currentProfile = profiles[0];
      if (!currentProfile?.monthlySalary) return;
      const now = new Date();
      const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      const incomeTable = transaction.table('incomes');
      const alreadyMigrated = await incomeTable.where('month').equals(month).count();
      if (alreadyMigrated) return;
      const timestamp = now.toISOString();
      await incomeTable.add({
        month,
        type: 'Salary',
        amount: currentProfile.monthlySalary,
        note: 'Migrated starting salary',
        createdAt: timestamp,
        updatedAt: timestamp,
      });
    });
    this.version(4).stores({
      monthClosures: 'month, closedAt',
    });
    this.version(5).stores({
      cardPayments: '++id, cardId, date, createdAt',
    });
    this.version(6).stores({
      coachFeedback: '++id, reportId, month, createdAt',
    });
  }

  async exportAll(): Promise<BackupData> {
    const [profile, expenses, incomes, monthClosures, savingsChecklist, creditCards, cardPayments, meals, waterLogs, aiReports, coachFeedback] =
      await Promise.all([
        this.profile.toArray(),
        this.expenses.toArray(),
        this.incomes.toArray(),
        this.monthClosures.toArray(),
        this.savingsChecklist.toArray(),
        this.creditCards.toArray(),
        this.cardPayments.toArray(),
        this.meals.toArray(),
        this.waterLogs.toArray(),
        this.aiReports.toArray(),
        this.coachFeedback.toArray(),
      ]);

    return {
      version: 5,
      exportedAt: new Date().toISOString(),
      profile,
      expenses,
      incomes,
      monthClosures,
      savingsChecklist,
      creditCards,
      cardPayments,
      meals,
      waterLogs,
      aiReports,
      coachFeedback,
    };
  }

  async importAll(value: unknown): Promise<void> {
    if (!isBackupData(value)) {
      throw new Error('Backup JSON is not a valid LifeOS export.');
    }

    await this.transaction(
      'rw',
      this.tables,
      async () => {
        await Promise.all(this.tables.map((table) => table.clear()));
        await Promise.all([
          this.profile.bulkPut(value.profile),
          this.expenses.bulkPut(value.expenses),
          this.incomes.bulkPut(value.incomes ?? []),
          this.monthClosures.bulkPut(value.monthClosures ?? []),
          this.savingsChecklist.bulkPut(value.savingsChecklist),
          this.creditCards.bulkPut(value.creditCards),
          this.cardPayments.bulkPut(value.cardPayments ?? []),
          this.meals.bulkPut(value.meals),
          this.waterLogs.bulkPut(value.waterLogs),
          this.aiReports.bulkPut(value.aiReports),
          this.coachFeedback.bulkPut(value.coachFeedback ?? []),
        ]);
      },
    );
  }
}

function isBackupData(value: unknown): value is BackupData {
  if (!value || typeof value !== 'object') return false;
  const backup = value as Record<string, unknown>;
  return (
    (backup['version'] === 1 ||
      backup['version'] === 2 ||
      backup['version'] === 3 ||
      backup['version'] === 4 ||
      backup['version'] === 5) &&
    Array.isArray(backup['profile']) &&
    Array.isArray(backup['expenses']) &&
    (backup['version'] === 1 || Array.isArray(backup['incomes'])) &&
    ((backup['version'] === 1 || backup['version'] === 2) ||
      Array.isArray(backup['monthClosures'])) &&
    Array.isArray(backup['savingsChecklist']) &&
    Array.isArray(backup['creditCards']) &&
    ((backup['version'] === 1 ||
      backup['version'] === 2 ||
      backup['version'] === 3) ||
      Array.isArray(backup['cardPayments'])) &&
    Array.isArray(backup['meals']) &&
    Array.isArray(backup['waterLogs']) &&
    Array.isArray(backup['aiReports']) &&
    (backup['version'] !== 5 || Array.isArray(backup['coachFeedback']))
  );
}
