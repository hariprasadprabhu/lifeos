import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { WaterReminderService } from './core/water-reminder.service';
import { DailyBudgetAiService } from './core/daily-budget-ai.service';

@Component({
  imports: [RouterOutlet],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  constructor() {
    inject(WaterReminderService);
    inject(DailyBudgetAiService);
  }
}
