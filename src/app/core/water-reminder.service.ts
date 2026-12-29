import { DestroyRef, Injectable, inject, signal } from '@angular/core';

const REMINDERS_ENABLED_KEY = 'lifeos.waterRemindersEnabled';
const NEXT_REMINDER_KEY = 'lifeos.nextWaterReminderAt';
const REMINDER_INTERVAL_MS = 90 * 60 * 1000;

type ReminderPermission = NotificationPermission | 'unsupported';

@Injectable({ providedIn: 'root' })
export class WaterReminderService {
  readonly supported = signal(typeof Notification !== 'undefined');
  readonly permission = signal<ReminderPermission>(this.currentPermission());
  readonly enabled = signal(this.readEnabled());
  readonly error = signal('');
  readonly nextReminderAt = signal<number | null>(this.readNextReminderAt());

  private timerId: ReturnType<typeof setTimeout> | null = null;
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    this.refreshPermission();
    if (this.enabled() && this.permission() === 'granted') {
      this.schedule();
    }

    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    window.addEventListener('focus', this.handleWindowFocus);
    this.destroyRef.onDestroy(() => {
      this.clearTimer();
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
      window.removeEventListener('focus', this.handleWindowFocus);
    });
  }

  async enable(): Promise<void> {
    this.error.set('');
    this.refreshPermission();

    if (!this.supported()) {
      this.error.set('Notifications are not supported by this browser.');
      return;
    }

    const permission =
      this.permission() === 'granted' ? 'granted' : await Notification.requestPermission();
    this.permission.set(permission);

    if (permission !== 'granted') {
      this.error.set(
        permission === 'denied'
          ? 'Notifications are blocked. Allow them in browser settings first.'
          : 'Notification permission was not granted.',
      );
      return;
    }

    this.setEnabled(true);
    this.setNextReminderAt(Date.now() + REMINDER_INTERVAL_MS);
    this.schedule();
  }

  disable(): void {
    this.setEnabled(false);
    this.setNextReminderAt(null);
    this.error.set('');
    this.clearTimer();
  }

  private schedule(): void {
    this.clearTimer();
    if (!this.enabled() || this.permission() !== 'granted') return;

    const nextAt = this.nextReminderAt();
    if (nextAt === null || nextAt <= Date.now()) {
      void this.showReminder();
      return;
    }

    this.timerId = setTimeout(() => {
      void this.showReminder();
    }, nextAt - Date.now());
  }

  private async showReminder(): Promise<void> {
    if (!this.enabled() || Notification.permission !== 'granted') {
      this.refreshPermission();
      return;
    }

    try {
      const options: NotificationOptions = {
        body: 'Take a water break and log a glass.',
        icon: '/icons/icon-192x192.png',
        badge: '/icons/icon-72x72.png',
        tag: 'lifeos-water-reminder',
        data: { url: '/water' },
      };
      const registration = await navigator.serviceWorker?.getRegistration();

      if (registration) {
        await registration.showNotification('Drink some water', options);
      } else {
        new Notification('Drink some water', options);
      }

      this.setNextReminderAt(Date.now() + REMINDER_INTERVAL_MS);
      this.schedule();
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'The reminder could not be shown.');
    }
  }

  private readonly handleVisibilityChange = (): void => {
    if (document.visibilityState === 'visible') this.resumeSchedule();
  };

  private readonly handleWindowFocus = (): void => this.resumeSchedule();

  private resumeSchedule(): void {
    this.refreshPermission();
    if (this.enabled() && this.permission() === 'granted') this.schedule();
  }

  private refreshPermission(): void {
    this.permission.set(this.currentPermission());
  }

  private currentPermission(): ReminderPermission {
    return typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;
  }

  private readEnabled(): boolean {
    return localStorage.getItem(REMINDERS_ENABLED_KEY) === 'true';
  }

  private setEnabled(enabled: boolean): void {
    localStorage.setItem(REMINDERS_ENABLED_KEY, String(enabled));
    this.enabled.set(enabled);
  }

  private readNextReminderAt(): number | null {
    const value = Number(localStorage.getItem(NEXT_REMINDER_KEY));
    return Number.isFinite(value) && value > 0 ? value : null;
  }

  private setNextReminderAt(value: number | null): void {
    if (value === null) {
      localStorage.removeItem(NEXT_REMINDER_KEY);
    } else {
      localStorage.setItem(NEXT_REMINDER_KEY, String(value));
    }
    this.nextReminderAt.set(value);
  }

  private clearTimer(): void {
    if (this.timerId !== null) {
      clearTimeout(this.timerId);
      this.timerId = null;
    }
  }
}
