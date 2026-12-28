import { Injectable, inject } from '@angular/core';
import { LifeDatabase } from './db.service';

@Injectable({ providedIn: 'root' })
export class BackupService {
  private readonly db = inject(LifeDatabase);

  async download(): Promise<void> {
    const backup = await this.db.exportAll();
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `lifeos-backup-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  async restore(file: File): Promise<void> {
    if (file.size > 25 * 1024 * 1024) {
      throw new Error('Backup file must be smaller than 25 MB.');
    }
    let value: unknown;
    try {
      value = JSON.parse(await file.text());
    } catch {
      throw new Error('Backup file does not contain valid JSON.');
    }
    await this.db.importAll(value);
  }
}
