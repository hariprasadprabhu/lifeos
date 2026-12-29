import { Injectable, inject } from '@angular/core';
import { LifeDatabase } from './db.service';
import { localDate, monthRange } from './date.util';
import { GeminiService } from './gemini.service';
import { Meal, WaterLog } from './models';

export interface HealthSnapshot {
  meals: Meal[];
  calories: number;
  protein: number;
  waterMl: number;
}

@Injectable({ providedIn: 'root' })
export class HealthService {
  private readonly db = inject(LifeDatabase);
  private readonly gemini = inject(GeminiService);

  async today(): Promise<HealthSnapshot> {
    const today = localDate();
    const meals = await this.db.meals.where('date').equals(today).reverse().toArray();
    const logs = await this.db.waterLogs.where('date').equals(today).toArray();
    return {
      meals,
      calories: meals.reduce((sum, meal) => sum + meal.nutrition.calories, 0),
      protein: meals.reduce((sum, meal) => sum + meal.nutrition.protein, 0),
      waterMl: logs.reduce((sum, log) => sum + log.amountMl, 0),
    };
  }

  async logMeal(description: string): Promise<Meal> {
    const profile = await this.db.profile.get('current');
    if (!profile) throw new Error('Profile not found.');
    const today = await this.today();
    const result = await this.gemini.mealNutrition(
      description,
      Math.max(0, profile.calorieTarget - today.calories),
      Math.max(0, profile.proteinTarget - today.protein),
    );
    const meal: Meal = {
      description: description.trim(),
      date: localDate(),
      nutrition: {
        calories: Math.max(0, result.calories),
        protein: Math.max(0, result.protein),
        carbs: Math.max(0, result.carbs),
        fat: Math.max(0, result.fat),
      },
      nextMealSuggestion: result.nextMealSuggestion,
      estimationNotes: result.estimationNotes,
      createdAt: new Date().toISOString(),
    };
    await this.db.meals.add(meal);
    return meal;
  }

  async removeMeal(id: number): Promise<void> {
    await this.db.meals.delete(id);
  }

  async addWater(amountMl: 250 | 500): Promise<void> {
    await this.db.waterLogs.add({
      amountMl,
      date: localDate(),
      createdAt: new Date().toISOString(),
    });
  }

  async monthlyConsistency(now = new Date()): Promise<{ protein: number; water: number }> {
    const profile = await this.db.profile.get('current');
    if (!profile) return { protein: 0, water: 0 };
    const [start, end] = monthRange(now);
    const [meals, waterLogs] = await Promise.all([
      this.db.meals.where('date').between(start, end, true, true).toArray(),
      this.db.waterLogs.where('date').between(start, end, true, true).toArray(),
    ]);
    const elapsedDays = now.getDate();
    const protein =
      meals.reduce((sum, meal) => sum + meal.nutrition.protein, 0) /
      (profile.proteinTarget * elapsedDays);
    const water =
      waterLogs.reduce((sum, log) => sum + log.amountMl / 1000, 0) /
      (profile.waterTargetLiters * elapsedDays);
    return {
      protein: Math.round(Math.min(1, protein) * 100),
      water: Math.round(Math.min(1, water) * 100),
    };
  }
}
