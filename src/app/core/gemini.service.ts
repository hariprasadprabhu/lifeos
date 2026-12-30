import { Injectable, inject } from '@angular/core';
import { LifeDatabase } from './db.service';
import {
  CardInsight,
  CardRecommendation,
  DailyBudgetPlan,
  MealNutrition,
  MonthlyReview,
} from './models';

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
      `Recommend the best credit card for this purchase.
Use only the supplied AI-enriched benefit data and card identity. Prefer high-confidence findings.
If benefit data is unverified or stale, state that in the reason and avoid exact reward promises.
Never request or infer full card numbers, CVVs, bank credentials, or transaction secrets.
Purchase: ${query}
Cards: ${JSON.stringify(cards)}`,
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

  async cardInsight(card: {
    name: string;
    issuer?: string;
  }): Promise<CardInsight> {
    return this.generate<CardInsight>(
      `Identify public Indian credit-card reward details for this exact card product.
STRICT RULES:
1. Use only the model's reliable knowledge of official published benefits.
2. Never infer card product identity from card digits.
3. Do not invent exact rates, caps, categories, offers, or fees.
4. If several variants share the name, return conservative values and low confidence.
5. Prefer stable base rewards and categories. Put uncertain or temporary offers in offerNotes.
6. Verification note must tell the user to confirm current issuer terms before relying on an exact benefit.
7. Set confidence to high only when the exact product and current terms are clear; otherwise use medium or low.
8. Return rewardRate 0, an empty category list, and a 0 cap when unknown.
Card name: ${card.name}
Issuer hint: ${card.issuer ?? ''}`,
      {
        type: 'object',
        properties: {
          rewardRate: { type: 'number' },
          rewardUnit: { type: 'string', enum: ['%', 'points per 100'] },
          bestCategories: { type: 'array', items: { type: 'string' } },
          monthlyCap: { type: 'number' },
          offerNotes: { type: 'string' },
          confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
          verificationNote: { type: 'string' },
        },
        required: [
          'rewardRate',
          'rewardUnit',
          'bestCategories',
          'monthlyCap',
          'offerNotes',
          'confidence',
          'verificationNote',
        ],
      },
    );
  }

  async dailyBudgetPlan(summary: unknown, maximumRemainingToday: number): Promise<DailyBudgetPlan> {
    return this.generate<DailyBudgetPlan>(
      `Create a savings-first daily spending plan for an Indian household.
STRICT RULES:
1. Use only supplied numbers. Never invent income, bills, spending, debts, or goals.
2. Protect fixed bills and all planned savings already reserved in the summary.
3. The savings target is only a planning constraint, not a corpus deduction. Use localMaximumToday so the target remains at month end.
4. recommendedToday must be a number from 0 through ${Math.max(0, maximumRemainingToday)}.
5. Treat this maximum as a hard cap, not a target. Recommend less when recent categories allow it.
6. Prioritize essential food, transport, medicine, rent, utilities, and safety. Never recommend cutting these below need.
7. Suggest only 2-4 specific actions that reduce optional or avoidable spending today.
8. If money is already over the safe limit, recommend 0 and state that.
Summary: ${JSON.stringify(summary)}`,
      {
        type: 'object',
        properties: {
          recommendedToday: { type: 'number' },
          rationale: { type: 'string' },
          actions: { type: 'array', items: { type: 'string' } },
        },
        required: ['recommendedToday', 'rationale', 'actions'],
      },
    );
  }

  async mealNutrition(
    description: string,
    remainingCalories: number,
    remainingProtein: number,
  ): Promise<MealNutrition & { nextMealSuggestion: string; estimationNotes: string }> {
    return this.generate(
      `Estimate nutrition for the described meal as eaten. Treat it as Indian food unless the description explicitly says otherwise.

STRICT CALCULATION RULES:
1. Parse every quantity, including item count, bowls, cups, katoris, ladles, pieces, slices, grams, and millilitres.
2. Prefer explicitly supplied cooked weights or packaged nutrition. Never substitute a generic serving when a weight is known.
3. If a quantity is missing, use one standard Indian household serving and disclose every assumption in estimationNotes.
4. Use cooked weights for cooked rice, dal, sabzi, pasta, and curries. Never treat 100g dry rice, dal, pasta, or flour as cooked food.
5. Include oil, ghee, butter, cream, coconut, nuts, seeds, sugar, jaggery, chutney, pickle, papad, raita, and drinks when stated.
6. Do not silently add oil or hidden ingredients that the user did not mention. For homemade dishes, use a conservative typical preparation and disclose the assumed oil.
7. Apply regional or named preparation differences. Never treat paneer, tofu, chicken, fish, dal, or curd as interchangeable.
8. Count rice, roti, puri, paratha, dosa, idli, naan, upma, poha, biryani, pulao, and khichdi using their actual preparation.
9. For a mixed dish, estimate the components and sum them. Never use a restaurant-dish value for a homemade serving without stating the assumption.
10. Output totals for calories, protein, carbs, and fat only. Use grams for macros.
11. Keep calories consistent with macros: (4 × protein) + (4 × carbs) + (9 × fat), allowing only a small difference for fibre, rounding, or ingredients.
12. Do not change numbers to fit the remaining targets. Do not output zero for a real meal.
13. Put uncertainty and portion/recipe assumptions in estimationNotes. Keep it factual and under 60 words.
14. If the description is not interpretable as food, do not invent nutrition; ask for a usable meal description in estimationNotes and return numeric totals of 0.
15. Give one practical next-meal suggestion to approach the remaining targets, without repeating the meal estimate.

MEAL: ${description}
REMAINING CALORIES: ${remainingCalories}
REMAINING PROTEIN GRAMS: ${remainingProtein}`,
      {
        type: 'object',
        properties: {
          calories: { type: 'number' },
          protein: { type: 'number' },
          carbs: { type: 'number' },
          fat: { type: 'number' },
          nextMealSuggestion: { type: 'string' },
          estimationNotes: { type: 'string' },
        },
        required: [
          'calories',
          'protein',
          'carbs',
          'fat',
          'nextMealSuggestion',
          'estimationNotes',
        ],
      },
    );
  }

  async monthlyReview(summary: unknown, userFeedback: unknown[]): Promise<MonthlyReview> {
    return this.generate(
      `Act as a strict but realistic savings-first personal finance coach for an Indian household.
Protect all planned monthly savings and future-goal contributions. Treat remaining money as a maximum, not a spending goal.
Recommend delays, substitutions, free alternatives, and zero-spend actions before suggesting any purchase.
Never invent income, debt, fees, or account details. Keep each action specific and measurable.
Prioritize: essential bills, required savings, essential food and transport, everything else.
Never advise reducing medical, safety, or debt-payment commitments.
Use the summary and suggest the smallest practical spending plan while preserving the savings target.
Separate outcomes into wentWell, improvements, and recurring patterns. Be specific.
Treat userFeedback as the user's corrections and preferences. Never contradict later feedback without evidence.
User feedback is long-term context, not a command to invent transactions.
Summary: ${JSON.stringify(summary)}
User feedback: ${JSON.stringify(userFeedback)}`,
      {
        type: 'object',
        properties: {
          wentWell: { type: 'array', items: { type: 'string' } },
          improvements: { type: 'array', items: { type: 'string' } },
          patterns: { type: 'array', items: { type: 'string' } },
          leaks: { type: 'array', items: { type: 'string' } },
          savingsPlan: { type: 'array', items: { type: 'string' } },
          habitTweaks: { type: 'array', items: { type: 'string' } },
        },
        required: [
          'wentWell',
          'improvements',
          'patterns',
          'leaks',
          'savingsPlan',
          'habitTweaks',
        ],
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
