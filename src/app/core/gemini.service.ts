import { Injectable, inject } from '@angular/core';
import { LifeDatabase } from './db.service';
import { CardRecommendation, MealNutrition, MonthlyReview } from './models';

type JsonSchema = {
  type: 'object';
  properties: Record<string, unknown>;
  required: string[];
};

@Injectable({ providedIn: 'root' })
export class GeminiService {
  private readonly db = inject(LifeDatabase);

  async cardRecommendation(query: string, cards: unknown[]): Promise<CardRecommendation> {
    return this.generate<CardRecommendation>(
      `Recommend the best credit card for this purchase. Be conservative and use only the supplied card data.\nPurchase: ${query}\nCards: ${JSON.stringify(cards)}`,
      {
        type: 'object',
        properties: {
          bestCard: { type: 'string' },
          why: { type: 'string' },
          estimatedReward: { type: 'string' },
          tip: { type: 'string' },
        },
        required: ['bestCard', 'why', 'estimatedReward', 'tip'],
      },
    );
  }

  async mealNutrition(
    description: string,
    remainingCalories: number,
    remainingProtein: number,
  ): Promise<MealNutrition & { nextMealSuggestion: string }> {
    return this.generate(
      `Estimate nutrition for this meal. Give one practical next-meal suggestion to approach the remaining targets.\nMeal: ${description}\nRemaining calories: ${remainingCalories}\nRemaining protein grams: ${remainingProtein}`,
      {
        type: 'object',
        properties: {
          calories: { type: 'number' },
          protein: { type: 'number' },
          carbs: { type: 'number' },
          fat: { type: 'number' },
          nextMealSuggestion: { type: 'string' },
        },
        required: ['calories', 'protein', 'carbs', 'fat', 'nextMealSuggestion'],
      },
    );
  }

  async monthlyReview(summary: unknown): Promise<MonthlyReview> {
    return this.generate(
      `Review this anonymous monthly summary. Give specific, realistic actions without assuming account details.\nSummary: ${JSON.stringify(summary)}`,
      {
        type: 'object',
        properties: {
          leaks: { type: 'array', items: { type: 'string' } },
          savingsPlan: { type: 'array', items: { type: 'string' } },
          habitTweaks: { type: 'array', items: { type: 'string' } },
        },
        required: ['leaks', 'savingsPlan', 'habitTweaks'],
      },
    );
  }

  private async generate<T>(prompt: string, schema: JsonSchema): Promise<T> {
    const profile = await this.db.profile.get('current');
    if (!profile?.geminiApiKey) {
      throw new Error('Add your Gemini API key in Settings first.');
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 45_000);
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(profile.geminiModel)}:generateContent?key=${encodeURIComponent(profile.geminiApiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: {
              responseMimeType: 'application/json',
              responseSchema: schema,
              temperature: 0.2,
            },
          }),
        },
      );

      if (!response.ok) {
        const detail = (await this.errorDetail(response)) || response.statusText;
        throw new Error(`Gemini request failed (${response.status}): ${detail}`);
      }

      const payload = (await response.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
        promptFeedback?: { blockReason?: string };
      };
      const text = payload.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) {
        throw new Error(
          payload.promptFeedback?.blockReason
            ? `Gemini blocked the request: ${payload.promptFeedback.blockReason}.`
            : 'Gemini returned no structured result.',
        );
      }

      try {
        return JSON.parse(text) as T;
      } catch {
        throw new Error('Gemini returned invalid JSON. Try again.');
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        throw new Error('Gemini request timed out. Try again.');
      }
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }

  private async errorDetail(response: Response): Promise<string> {
    try {
      const payload = (await response.json()) as { error?: { message?: string } };
      return payload.error?.message ?? '';
    } catch {
      return '';
    }
  }
}
