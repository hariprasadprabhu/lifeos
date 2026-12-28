import { Injectable } from '@angular/core';
import Dexie, { Table } from 'dexie';
import {
  AiReport,
  BackupData,
  CreditCard,
  Expense,
  Meal,
  Profile,
  SavingsChecklistItem,
  WaterLog,
} from './models';

@Injectable({ providedIn: 'root' })
export class LifeDatabase extends Dexie {
  readonly profile!: Table<Profile, string>;
  readonly expenses!: Table<Expense, number>;
  readonly savingsChecklist!: Table<SavingsChecklistItem, number>;
  readonly creditCards!: Table<CreditCard, number>;
  readonly meals!: Table<Meal, number>;
  readonly waterLogs!: Table<WaterLog, number>;
  readonly aiReports!: Table<AiReport, number>;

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
  }

  async exportAll(): Promise<BackupData> {
    const [profile, expenses, savingsChecklist, creditCards, meals, waterLogs, aiReports] =
      await Promise.all([
        this.profile.toArray(),
        this.expenses.toArray(),
        this.savingsChecklist.toArray(),
        this.creditCards.toArray(),
        this.meals.toArray(),
        this.waterLogs.toArray(),
        this.aiReports.toArray(),
      ]);

    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      profile,
      expenses,
      savingsChecklist,
      creditCards,
      meals,
      waterLogs,
      aiReports,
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
          this.savingsChecklist.bulkPut(value.savingsChecklist),
          this.creditCards.bulkPut(value.creditCards),
          this.meals.bulkPut(value.meals),
          this.waterLogs.bulkPut(value.waterLogs),
          this.aiReports.bulkPut(value.aiReports),
        ]);
      },
    );
  }
}

function isBackupData(value: unknown): value is BackupData {
  if (!value || typeof value !== 'object') return false;
  const backup = value as Record<string, unknown>;
  return (
    backup['version'] === 1 &&
    Array.isArray(backup['profile']) &&
    Array.isArray(backup['expenses']) &&
    Array.isArray(backup['savingsChecklist']) &&
    Array.isArray(backup['creditCards']) &&
    Array.isArray(backup['meals']) &&
    Array.isArray(backup['waterLogs']) &&
    Array.isArray(backup['aiReports'])
  );
}
