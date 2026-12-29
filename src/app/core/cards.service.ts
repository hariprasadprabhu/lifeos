import { Injectable, inject } from '@angular/core';
import { LifeDatabase } from './db.service';
import { localDate, monthKey } from './date.util';
import { GeminiService } from './gemini.service';
import { CardBalance, CardInsight, CardRecommendation, CreditCard } from './models';

@Injectable({ providedIn: 'root' })
export class CardsService {
  private readonly db = inject(LifeDatabase);
  private readonly gemini = inject(GeminiService);

  async list(): Promise<CreditCard[]> {
    const cards = await this.db.creditCards.orderBy('name').toArray();
    return cards.map((card) => ({
      ...card,
      cardholderName: card.cardholderName ?? '',
      lastFour: card.lastFour ?? '',
      aiConfidence: card.aiConfidence ?? 'unverified',
    }));
  }

  async add(card: Omit<CreditCard, 'id' | 'createdAt'>): Promise<number> {
    if (!card.name.trim()) throw new Error('Card name is required.');
    if (card.creditLimit < 0) throw new Error('Credit limit cannot be negative.');
    return Number(
      await this.db.creditCards.add({
        ...card,
        name: card.name.trim(),
        cardholderName: card.cardholderName.trim(),
        lastFour: card.lastFour.replace(/\D/g, '').slice(-4),
        creditLimit: Number(card.creditLimit) || 0,
        expiryMonth: card.expiryMonth?.trim() ?? '',
        createdAt: new Date().toISOString(),
      }),
    );
  }

  async update(
    id: number,
    card: Omit<CreditCard, 'id' | 'createdAt'>,
  ): Promise<void> {
    if (!card.name.trim()) throw new Error('Card name is required.');
    if (card.creditLimit < 0) throw new Error('Credit limit cannot be negative.');
    const existing = await this.db.creditCards.get(id);
    if (!existing) throw new Error('Credit card not found.');
    await this.db.creditCards.update(id, {
      ...card,
      name: card.name.trim(),
      cardholderName: card.cardholderName.trim(),
      lastFour: card.lastFour.replace(/\D/g, '').slice(-4),
      creditLimit: Number(card.creditLimit) || 0,
      expiryMonth: card.expiryMonth?.trim() ?? '',
    });
  }

  async refreshInsight(card: CreditCard): Promise<CardInsight> {
    if (card.id === undefined) throw new Error('Save the card before AI enrichment.');
    const insight = await this.gemini.cardInsight({ name: card.name });
    await this.db.creditCards.update(card.id, {
      rewardRate: Math.max(0, insight.rewardRate),
      rewardUnit: insight.rewardUnit,
      bestCategories: insight.bestCategories.map((item) => item.trim()).filter(Boolean),
      monthlyCap: Math.max(0, insight.monthlyCap),
      offerNotes: `${insight.offerNotes} ${insight.verificationNote}`.trim(),
      aiConfidence: insight.confidence,
      aiCheckedAt: new Date().toISOString(),
    });
    return insight;
  }

  async refreshMonthlyInsights(cards: CreditCard[]): Promise<number> {
    const currentMonth = monthKey();
    const stale = cards.filter((card) => card.aiCheckedAt?.slice(0, 7) !== currentMonth);
    if (!stale.length) return 0;
    const results = await Promise.allSettled(stale.map((card) => this.refreshInsight(card)));
    const failures = results.filter((result) => result.status === 'rejected');
    if (failures.length) {
      const first = failures[0] as PromiseRejectedResult;
      throw first.reason;
    }
    return stale.length;
  }

  async remove(id: number): Promise<void> {
    const balance = (await this.balances()).find((item) => item.card.id === id);
    if (balance?.outstanding) {
      throw new Error('Mark this card paid before deleting it.');
    }
    await this.db.creditCards.delete(id);
  }

  async balances(): Promise<CardBalance[]> {
    const [cards, expenses, payments] = await Promise.all([
      this.list(),
      this.db.expenses.toArray(),
      this.db.cardPayments.toArray(),
    ]);
    const currentMonth = monthKey();
    return cards
      .map((card) => {
        const cardExpenses = expenses.filter(
          (expense) =>
            expense.paymentMethod === 'Credit Card' &&
            expense.cardId === card.id,
        );
        const legacyPaid = cardExpenses
          .filter((expense) => expense.cardPaidAt)
          .reduce((sum, expense) => sum + expense.amount, 0);
        const paid = payments
          .filter((payment) => payment.cardId === card.id)
          .reduce((sum, payment) => sum + payment.amount, 0);
        const spent = cardExpenses.reduce((sum, expense) => sum + expense.amount, 0);
        const outstanding = Math.max(0, spent - legacyPaid - paid);
        const currentMonthSpent = cardExpenses
          .filter((expense) => expense.date.slice(0, 7) === currentMonth)
          .reduce((sum, expense) => sum + expense.amount, 0);
        const creditLimit = Math.max(0, card.creditLimit ?? 0);
        const availableCredit = creditLimit ? Math.max(0, creditLimit - outstanding) : 0;
        return {
          card,
          outstanding,
          unpaidExpenses: outstanding > 0
            ? cardExpenses.filter((expense) => !expense.cardPaidAt).length
            : 0,
          currentMonthSpent,
          availableCredit,
          utilizationPercent: creditLimit
            ? Math.min(100, Math.round((outstanding / creditLimit) * 100))
            : 0,
        };
      });
  }

  async markPaid(cardId: number, amount?: number): Promise<void> {
    const cardBalance = (await this.balances()).find((balance) => balance.card.id === cardId);
    if (!cardBalance || cardBalance.outstanding <= 0) {
      throw new Error('This card has no unpaid expenses.');
    }
    const payment = Number(amount ?? cardBalance.outstanding);
    if (!Number.isFinite(payment) || payment <= 0) {
      throw new Error('Payment requires a positive amount.');
    }
    if (payment > cardBalance.outstanding) {
      throw new Error(`Payment cannot exceed ${cardBalance.outstanding}.`);
    }
    await this.db.cardPayments.add({
      cardId,
      amount: payment,
      date: localDate(),
      createdAt: new Date().toISOString(),
    });
  }

  recommend(query: string, cards: CreditCard[]): Promise<CardRecommendation> {
    if (!query.trim()) throw new Error('Describe the planned purchase.');
    if (!cards.length) throw new Error('Add a credit card first.');
    return this.gemini.cardRecommendation(
      query.trim(),
      cards.map(
        ({
          id,
          name,
          rewardRate,
          rewardUnit,
          bestCategories,
          monthlyCap,
          offerNotes,
          aiCheckedAt,
          aiConfidence,
        }) => ({
          id,
          name,
          rewardRate,
          rewardUnit,
          bestCategories,
          monthlyCap,
          offerNotes,
          aiCheckedAt,
          aiConfidence,
        }),
      ),
    );
  }
}
