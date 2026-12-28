import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CardsService } from '../core/cards.service';
import { CardBalance, CardRecommendation, CreditCard } from '../core/models';
import { ProfileService } from '../core/profile.service';

@Component({
  selector: 'app-cards',
  imports: [FormsModule],
  template: `
    <section class="page-heading">
      <div><p class="eyebrow">REWARDS</p><h1>Card optimizer</h1></div>
      <button class="button primary compact" (click)="showCard.set(true)">+ Card</button>
    </section>

    <section class="assistant-card card">
      <div class="assistant-symbol">✦</div>
      <h2>Which card should I use?</h2>
      <p>Describe the purchase. LifeOS compares reward rules and offer notes.</p>
      <form class="search-form" (ngSubmit)="recommend()">
        <input name="purchase" [(ngModel)]="purchase" required placeholder="₹4,500 flight booking or Swiggy dinner" />
        <button class="button primary" [disabled]="thinking()">{{ thinking() ? 'Checking…' : 'Ask AI' }}</button>
      </form>
    </section>

    @if (error()) { <p class="error-banner">{{ error() }}</p> }
    @if (recommendation(); as result) {
      <article class="recommendation-card card">
        <p class="eyebrow">BEST CARD</p>
        <h2>{{ result.bestCard }}</h2>
        <p>{{ result.why }}</p>
        <div class="reward-row"><span>Estimated reward</span><strong>{{ result.estimatedReward }}</strong></div>
        <div class="tip-box"><span>Tip</span>{{ result.tip }}</div>
      </article>
    }

    @if (balances().length) {
      <section class="section-block card outstanding-section">
        <div class="section-heading"><h2>Card payments due</h2><span>Not deducted yet</span></div>
        @for (balance of balances(); track balance.card.id) {
          <div class="card-balance-row">
            <div><strong>{{ balance.card.name }}</strong><small>{{ balance.unpaidExpenses }} unpaid {{ balance.unpaidExpenses === 1 ? 'expense' : 'expenses' }}</small></div>
            <strong class="negative-amount">{{ profiles.money(-balance.outstanding) }}</strong>
            <button class="button primary compact" (click)="markPaid(balance)">Pay and deduct</button>
          </div>
        }
      </section>
    }

    <section class="section-block">
      <div class="section-heading"><h2>Your cards</h2><span>{{ cards().length }} saved</span></div>
      <div class="card-stack">
        @for (card of cards(); track card.id) {
          <article class="credit-card">
            <div class="credit-card-head"><span class="card-chip"></span><button class="ghost-button" (click)="remove(card)" aria-label="Delete card">Delete</button></div>
            <h2>{{ card.name }}</h2>
            <strong>{{ card.rewardRate }}{{ card.rewardUnit === '%' ? '%' : ' pts / 100' }} rewards</strong>
            <div class="tag-row">@for (category of card.bestCategories; track category) { <span>{{ category }}</span> }</div>
            <p>{{ card.offerNotes || 'No offer notes added.' }}</p>
            <small>Monthly cap: {{ profiles.money(card.monthlyCap) }}</small>
          </article>
        } @empty {
          <div class="card empty-state">Add cards to unlock purchase recommendations.</div>
        }
      </div>
    </section>

    @if (showCard()) {
      <div class="modal-backdrop" (click)="closeModal($event)">
        <section class="modal-sheet" role="dialog" aria-modal="true" aria-labelledby="card-title">
          <div class="modal-handle"></div>
          <div class="section-heading"><h2 id="card-title">Add credit card</h2><button class="icon-button" (click)="showCard.set(false)" aria-label="Close">×</button></div>
          <form #cardForm="ngForm" (ngSubmit)="saveCard()">
            <label>Card name<input name="name" [(ngModel)]="cardName" required placeholder="Travel Rewards" /></label>
            <div class="two-column">
              <label>Reward rate<input name="rate" type="number" min="0" step="0.1" [(ngModel)]="rewardRate" required /></label>
              <label>Reward unit<select name="unit" [(ngModel)]="rewardUnit"><option value="%">Cashback %</option><option value="points per 100">Points per 100</option></select></label>
            </div>
            <label>Best categories<input name="categories" [(ngModel)]="categoriesText" required placeholder="Dining, Travel, Online" /></label>
            <label>Monthly reward cap<input name="cap" type="number" min="0" [(ngModel)]="monthlyCap" required /></label>
            <label>Offer notes<textarea name="notes" [(ngModel)]="offerNotes" rows="3" placeholder="Flights: 5x until 31 Dec"></textarea></label>
            <button class="button primary full-width" [disabled]="cardForm.invalid || saving()">{{ saving() ? 'Saving…' : 'Save card' }}</button>
          </form>
        </section>
      </div>
    }
  `,
})
export class CardsComponent implements OnInit {
  readonly profiles = inject(ProfileService);
  private readonly service = inject(CardsService);
  readonly cards = signal<CreditCard[]>([]);
  readonly balances = signal<CardBalance[]>([]);
  readonly recommendation = signal<CardRecommendation | null>(null);
  readonly showCard = signal(false);
  readonly thinking = signal(false);
  readonly saving = signal(false);
  readonly error = signal('');
  purchase = '';
  cardName = '';
  rewardRate = 1;
  rewardUnit: '%' | 'points per 100' = '%';
  categoriesText = '';
  monthlyCap = 0;
  offerNotes = '';

  ngOnInit(): void {
    void this.load();
  }

  async recommend(): Promise<void> {
    this.thinking.set(true);
    this.error.set('');
    try {
      this.recommendation.set(await this.service.recommend(this.purchase, this.cards()));
    } catch (error) {
      this.error.set(this.message(error));
    } finally {
      this.thinking.set(false);
    }
  }

  async saveCard(): Promise<void> {
    this.saving.set(true);
    try {
      await this.service.add({
        name: this.cardName.trim(),
        rewardRate: Number(this.rewardRate),
        rewardUnit: this.rewardUnit,
        bestCategories: this.categoriesText.split(',').map((item) => item.trim()).filter(Boolean),
        monthlyCap: Number(this.monthlyCap),
        offerNotes: this.offerNotes.trim(),
      });
      this.showCard.set(false);
      this.cardName = '';
      await this.load();
    } catch (error) {
      this.error.set(this.message(error));
    } finally {
      this.saving.set(false);
    }
  }

  async remove(card: CreditCard): Promise<void> {
    if (card.id === undefined || !window.confirm(`Delete ${card.name}?`)) return;
    try {
      await this.service.remove(card.id);
      await this.load();
    } catch (error) {
      this.error.set(this.message(error));
    }
  }

  async markPaid(balance: CardBalance): Promise<void> {
    if (!window.confirm(`Mark ${balance.card.name} payment of ${this.profiles.money(balance.outstanding)} as paid? This will deduct it from this month's budget.`)) return;
    try {
      await this.service.markPaid(balance.card.id!);
      await this.load();
    } catch (error) {
      this.error.set(this.message(error));
    }
  }

  closeModal(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.showCard.set(false);
  }

  private async load(): Promise<void> {
    await this.profiles.load();
    const [cards, balances] = await Promise.all([this.service.list(), this.service.balances()]);
    this.cards.set(cards);
    this.balances.set(balances);
  }

  private message(error: unknown): string {
    return error instanceof Error ? error.message : 'Card operation failed.';
  }
}
