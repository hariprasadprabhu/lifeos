import { Injectable, inject } from '@angular/core';
import { LifeDatabase } from './db.service';
import { GeminiService } from './gemini.service';
import { CardBalance, CardRecommendation, CreditCard } from './models';

@Injectable({ providedIn: 'root' })
export class CardsService {
  private readonly db = inject(LifeDatabase);
  private readonly gemini = inject(GeminiService);

  list(): Promise<CreditCard[]> {
    return this.db.creditCards.orderBy('name').toArray();
  }

  async add(card: Omit<CreditCard, 'id' | 'createdAt'>): Promise<number> {
    if (!card.name.trim()) throw new Error('Card name is required.');
    return Number(await this.db.creditCards.add({ ...card, createdAt: new Date().toISOString() }));
  }

  async remove(id: number): Promise<void> {
    const unpaid = await this.db.expenses
      .where('cardId')
      .equals(id)
      .filter((expense) => !expense.cardPaidAt)
      .first();
    if (unpaid) {
      throw new Error('Mark this card paid before deleting it.');
    }
    await this.db.creditCards.delete(id);
  }

  async balances(): Promise<CardBalance[]> {
    const [cards, expenses] = await Promise.all([
      this.list(),
      this.db.expenses.toArray(),
    ]);
    return cards
      .map((card) => {
        const unpaid = expenses.filter(
          (expense) =>
            expense.paymentMethod === 'Credit Card' &&
            expense.cardId === card.id &&
            !expense.cardPaidAt,
        );
        return {
          card,
          outstanding: unpaid.reduce((sum, expense) => sum + expense.amount, 0),
          unpaidExpenses: unpaid.length,
        };
      })
      .filter((balance) => balance.outstanding > 0);
  }

  async markPaid(cardId: number): Promise<void> {
    const expenses = await this.db.expenses
      .where('cardId')
      .equals(cardId)
      .filter((expense) => !expense.cardPaidAt)
      .toArray();
    if (!expenses.length) {
      throw new Error('This card has no unpaid expenses.');
    }
    const paidAt = new Date().toISOString();
    await this.db.transaction('rw', this.db.expenses, () =>
      Promise.all(
        expenses.map((expense) => this.db.expenses.update(expense.id!, { cardPaidAt: paidAt })),
      ),
    );
  }

  recommend(query: string, cards: CreditCard[]): Promise<CardRecommendation> {
    if (!query.trim()) throw new Error('Describe the planned purchase.');
    if (!cards.length) throw new Error('Add a credit card first.');
    return this.gemini.cardRecommendation(query.trim(), cards);
  }
}
