import { Injectable, inject } from '@angular/core';
import { LifeDatabase } from './db.service';
import { GeminiService } from './gemini.service';
import { CardRecommendation, CreditCard } from './models';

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
    await this.db.creditCards.delete(id);
  }

  recommend(query: string, cards: CreditCard[]): Promise<CardRecommendation> {
    if (!query.trim()) throw new Error('Describe the planned purchase.');
    if (!cards.length) throw new Error('Add a credit card first.');
    return this.gemini.cardRecommendation(query.trim(), cards);
  }
}
