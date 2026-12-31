import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CardsService } from '../core/cards.service';
import { DailyBudgetAiService } from '../core/daily-budget-ai.service';
import { CardBalance, CardRecommendation, CreditCard } from '../core/models';
import { ProfileService } from '../core/profile.service';

@Component({
  selector: 'app-cards',
  imports: [FormsModule],
  template: `
    <section class="page-heading">
      <div><p class="eyebrow">REWARDS</p><h1>Card optimizer</h1></div>
      <button class="button primary compact" (click)="openCard()">+ Card</button>
    </section>

    <section class="assistant-card card">
      <div class="assistant-symbol">✦</div>
      <h2>Which card should I use?</h2>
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

    @if (dueBalances().length) {
      <section class="section-block card outstanding-section">
        <div class="section-heading"><h2>Card payments due</h2><span>Not deducted yet</span></div>
        @for (balance of dueBalances(); track balance.card.id) {
          <div class="card-balance-row">
            <div><strong>{{ balance.card.name }}</strong><small>{{ balance.unpaidExpenses }} unpaid {{ balance.unpaidExpenses === 1 ? 'expense' : 'expenses' }}</small></div>
            <strong class="negative-amount">{{ profiles.money(-balance.outstanding) }}</strong>
            <button class="button primary compact" (click)="openPayment(balance)">Pay bill</button>
          </div>
        }
      </section>
    }

    <section class="section-block">
      <div class="section-heading"><h2>Your cards</h2><span>{{ cards().length }} saved</span></div>
      <div class="card-stack">
        @for (card of cards(); track card.id) {
          <article class="credit-card">
            <div class="credit-card-head">
              <span class="card-chip"></span>
              <div class="credit-card-actions">
                <button class="ghost-button" (click)="openCard(card)">Edit</button>
                <button class="ghost-button" (click)="remove(card)" aria-label="Delete card">Delete</button>
              </div>
            </div>
            <h2>{{ card.name }}</h2>
            <small>{{ card.cardholderName || 'Name not entered' }} · •••• {{ card.lastFour || '----' }}</small>
            @if (card.aiConfidence !== 'unverified') {
              <strong>{{ card.rewardRate }}{{ card.rewardUnit === '%' ? '%' : ' pts / 100' }} rewards · {{ card.aiConfidence }} confidence</strong>
            } @else {
              <strong>Benefit details pending AI check</strong>
            }
            <div class="tag-row">@for (category of card.bestCategories.slice(0, 3); track category) { <span>{{ category }}</span> }</div>
            @if (balanceFor(card); as balance) {
              <div class="card-usage-grid">
                <div><span>Credit limit</span><strong>{{ profiles.money(card.creditLimit || 0) }}</strong></div>
                <div><span>Outstanding</span><strong>{{ profiles.money(balance.outstanding) }}</strong></div>
                <div><span>Spent this month</span><strong>{{ profiles.money(balance.currentMonthSpent) }}</strong></div>
                <div><span>Available credit</span><strong>{{ profiles.money(balance.availableCredit) }}</strong></div>
              </div>
              <div class="progress-bar card-utilization"><i [style.width.%]="balance.utilizationPercent"></i></div>
              <small>{{ balance.utilizationPercent }}% used · Reward cap: {{ profiles.money(card.monthlyCap) }}</small>
            }
            <small [class.expiry-warning]="renewalUrgent(card)">{{ renewalLabel(card) }}</small>
            <details class="card-ai-details">
              <summary>Benefit details</summary>
              <p>{{ card.offerNotes || 'AI has not analyzed this card yet.' }}</p>
              <button class="text-button ai-refresh-button" (click)="refreshInsight(card)" [disabled]="refreshing() === card.id">Check benefits now</button>
            </details>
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
          <div class="section-heading"><h2 id="card-title">{{ editingCardId ? 'Edit credit card' : 'Add credit card' }}</h2><button class="icon-button" (click)="closeCardSheet()" aria-label="Close">×</button></div>
          <form #cardForm="ngForm" (ngSubmit)="saveCard()">
            <label>Card product name<input name="name" [(ngModel)]="cardName" required placeholder="HDFC Millennia" /></label>
            <label>Name on card<input name="cardholder-name" [(ngModel)]="cardholderName" required autocomplete="cc-name" /></label>
            <div class="two-column">
              <label>Last 4 digits
                <input name="last-four" [(ngModel)]="lastFour" required minlength="4" maxlength="4" pattern="[0-9]{4}" inputmode="numeric" autocomplete="off" placeholder="1234" />
              </label>
              <label>Expiry
                <input name="expiry-month" type="month" [(ngModel)]="expiryMonth" required />
              </label>
            </div>
            <label>Credit limit
              <input name="credit-limit" type="number" min="0" [(ngModel)]="creditLimit" required inputmode="decimal" />
            </label>
            <p class="security-note">Only the last 4 digits are stored. Verify AI benefit estimates with issuer terms.</p>
            <button class="button primary full-width" [disabled]="cardForm.invalid || saving()">{{ saving() ? 'Saving…' : 'Save card' }}</button>
          </form>
        </section>
      </div>
    }

    @if (payingBalance(); as balance) {
      <div class="modal-backdrop" (click)="closePayment($event)">
        <section class="modal-sheet" role="dialog" aria-modal="true" aria-labelledby="payment-title">
          <div class="modal-handle"></div>
          <div class="section-heading"><h2 id="payment-title">Pay {{ balance.card.name }}</h2><button class="icon-button" (click)="payingBalance.set(null)" aria-label="Close">×</button></div>
          <p class="muted">Full bill: {{ profiles.money(balance.outstanding) }}. Change the amount for a partial payment.</p>
          <form #paymentForm="ngForm" (ngSubmit)="payCard()">
            <label>Payment amount
              <input name="payment-amount" type="number" min="0.01" [max]="balance.outstanding" step="0.01" [(ngModel)]="paymentAmount" required inputmode="decimal" />
            </label>
            <button class="button primary full-width" [disabled]="paymentForm.invalid || paying()">{{ paying() ? 'Saving…' : 'Record payment' }}</button>
          </form>
        </section>
      </div>
    }
  `,
})
export class CardsComponent implements OnInit {
  readonly profiles = inject(ProfileService);
  private readonly service = inject(CardsService);
  private readonly budgetAi = inject(DailyBudgetAiService);
  readonly cards = signal<CreditCard[]>([]);
  readonly balances = signal<CardBalance[]>([]);
  readonly payingBalance = signal<CardBalance | null>(null);
  readonly recommendation = signal<CardRecommendation | null>(null);
  readonly showCard = signal(false);
  readonly thinking = signal(false);
  readonly saving = signal(false);
  readonly paying = signal(false);
  readonly refreshing = signal<number | null>(null);
  readonly error = signal('');
  purchase = '';
  cardName = '';
  cardholderName = '';
  lastFour = '';
  editingCardId: number | undefined;
  creditLimit = 0;
  expiryMonth = '';
  paymentAmount = 0;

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
      const existing = this.cards().find((card) => card.id === this.editingCardId);
      const card: Omit<CreditCard, 'id' | 'createdAt'> = {
        name: this.cardName.trim(),
        cardholderName: this.cardholderName.trim(),
        lastFour: this.lastFour,
        rewardRate: existing?.rewardRate ?? 0,
        rewardUnit: existing?.rewardUnit ?? '%',
        bestCategories: existing?.bestCategories ?? [],
        monthlyCap: existing?.monthlyCap ?? 0,
        creditLimit: Number(this.creditLimit),
        expiryMonth: this.expiryMonth,
        offerNotes: existing?.offerNotes ?? '',
        aiCheckedAt: existing?.aiCheckedAt,
        aiConfidence: existing?.aiConfidence ?? 'unverified',
      };
      let cardId = this.editingCardId;
      if (this.editingCardId !== undefined) {
        await this.service.update(this.editingCardId, card);
      } else {
        cardId = await this.service.add(card);
      }
      this.closeCardSheet();
      await this.load(false);
      const saved = this.cards().find((item) => item.id === cardId);
      if (saved) await this.refreshInsight(saved);
    } catch (error) {
      this.error.set(this.message(error));
    } finally {
      this.saving.set(false);
    }
  }

  openCard(card?: CreditCard): void {
    this.editingCardId = card?.id;
    this.cardName = card?.name ?? '';
    this.cardholderName = card?.cardholderName ?? '';
    this.lastFour = card?.lastFour ?? '';
    this.creditLimit = card?.creditLimit ?? 0;
    this.expiryMonth = card?.expiryMonth ?? '';
    this.showCard.set(true);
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

  async refreshInsight(card: CreditCard): Promise<void> {
    if (card.id === undefined) return;
    this.refreshing.set(card.id);
    this.error.set('');
    try {
      await this.service.refreshInsight(card);
      await this.load(false);
    } catch (error) {
      this.error.set(
        `Card saved, but AI enrichment failed: ${this.message(error)}`,
      );
    } finally {
      this.refreshing.set(null);
    }
  }

  openPayment(balance: CardBalance): void {
    this.payingBalance.set(balance);
    this.paymentAmount = balance.outstanding;
  }

  async payCard(): Promise<void> {
    const balance = this.payingBalance();
    if (!balance?.card.id) return;
    this.paying.set(true);
    this.error.set('');
    try {
      await this.service.markPaid(balance.card.id, Number(this.paymentAmount));
      this.payingBalance.set(null);
      await this.load();
      this.budgetAi.markDirty();
    } catch (error) {
      this.error.set(this.message(error));
    } finally {
      this.paying.set(false);
    }
  }

  dueBalances(): CardBalance[] {
    return this.balances().filter((balance) => balance.outstanding > 0);
  }

  balanceFor(card: CreditCard): CardBalance | undefined {
    return this.balances().find((balance) => balance.card.id === card.id);
  }

  renewalLabel(card: CreditCard): string {
    if (!card.expiryMonth) return 'Renewal date not set';
    const [year, month] = card.expiryMonth.split('-').map(Number);
    const expiry = new Date(year, month, 0, 23, 59, 59);
    const label = expiry.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
    if (expiry < new Date()) return `Expired / renew since ${label}`;
    const now = new Date();
    const months = (expiry.getFullYear() - now.getFullYear()) * 12 +
      (expiry.getMonth() - now.getMonth());
    if (months <= 3) return `Renewal due ${label}`;
    return `Valid through ${label}`;
  }

  renewalUrgent(card: CreditCard): boolean {
    if (!card.expiryMonth) return true;
    const [year, month] = card.expiryMonth.split('-').map(Number);
    const now = new Date();
    return (year - now.getFullYear()) * 12 + (month - (now.getMonth() + 1)) <= 3;
  }

  closeModal(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.closeCardSheet();
  }

  closeCardSheet(): void {
    this.showCard.set(false);
    this.editingCardId = undefined;
  }

  closePayment(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.payingBalance.set(null);
  }

  private async load(refreshMonthly = true): Promise<void> {
    await this.profiles.load();
    const [cards, balances] = await Promise.all([this.service.list(), this.service.balances()]);
    this.cards.set(cards);
    this.balances.set(balances);
    if (!refreshMonthly || cards.length === 0) return;
    try {
      await this.service.refreshMonthlyInsights(cards);
      const [refreshedCards, refreshedBalances] = await Promise.all([
        this.service.list(),
        this.service.balances(),
      ]);
      this.cards.set(refreshedCards);
      this.balances.set(refreshedBalances);
    } catch (error) {
      this.error.set(`Monthly AI card check failed: ${this.message(error)}`);
    }
  }

  private message(error: unknown): string {
    return error instanceof Error ? error.message : 'Card operation failed.';
  }
}
