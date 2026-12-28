import { Injectable, inject, signal } from '@angular/core';
import { LifeDatabase } from './db.service';
import { Profile, Theme } from './models';

@Injectable({ providedIn: 'root' })
export class ProfileService {
  private readonly db = inject(LifeDatabase);
  readonly profile = signal<Profile | null>(null);
  readonly loading = signal(true);

  async load(): Promise<Profile | undefined> {
    const profile = await this.db.profile.get('current');
    this.profile.set(profile ?? null);
    this.loading.set(false);
    this.applyTheme(profile?.theme ?? 'system');
    return profile;
  }

  async save(profile: Profile): Promise<void> {
    const saved = { ...profile, updatedAt: new Date().toISOString() };
    await this.db.profile.put(saved);
    this.profile.set(saved);
    this.applyTheme(saved.theme);
  }

  applyTheme(theme: Theme): void {
    const dark =
      theme === 'dark' ||
      (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset['theme'] = dark ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]')?.setAttribute(
      'content',
      dark ? '#0b0d12' : '#f4f5f7',
    );
  }

  money(value: number): string {
    const symbol = this.profile()?.currency ?? '₹';
    const sign = value < 0 ? '−' : '';
    return `${sign}${symbol}${Math.abs(value).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
  }
}
