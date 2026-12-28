import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { CardsService } from '../core/cards.service';
import { localDate } from '../core/date.util';
import { FinanceService, FinanceSnapshot, SavingsService } from '../core/finance.service';
import { CardBalance, CreditCard, ExpenseCategory, PaymentMethod, SavingsChecklistItem } from '../core/models';
import { ProfileService } from '../core/profile.service';

@Component({
  selector: 'app-finance',
  imports: [FormsModule],
  template: `
    <section class="page-heading">
      <div><p class="eyebrow">MONEY</p><h1>Finance</h1></div>
      <button class="button primary compact" (click)="showExpense.set(true)">+ Expense</button>
    </section>

    @if (error()) { <p class="error-banner">{{ error() }}</p> }
    @if (snapshot(); as data) {
      <section class="overview-grid">
        <article class="card finance-stat">
          <span>Total spent</span><strong class="negative-amount">{{ profiles.money(-data.totalSpent) }}</strong>
          <small>Cash, UPI, and unpaid card purchases</small>
        </article>
        <article class="card finance-stat">
          <span>Spendable pool</span><strong>{{ profiles.money(data.monthSpendable) }}</strong>
          <small>Salary minus bills and declared savings</small>
        </article>
        <article class="card finance-stat accent-stat">
          <span>Remaining this month</span><strong>{{ profiles.money(data.remainingPool) }}</strong>
          <small>{{ data.remainingDays }} days left</small>
        </article>
        <article class="card finance-stat">
          <span>Daily safe limit</span><strong>{{ profiles.money(data.dailyLimit) }}</strong>
          <small>{{ profiles.money(data.dailyLimit - data.todaySpent) }} available today</small>
        </article>
      </section>

      @if (cardBalances().length) {
        <section class="card card-reminder">
          <div class="section-heading"><h2>Card payments pending</h2><span>Not deducted yet</span></div>
          @for (balance of cardBalances(); track balance.card.id) {
            <div class="card-balance-row">
              <div><strong>{{ balance.card.name }}</strong><small>{{ balance.unpaidExpenses }} unpaid {{ balance.unpaidExpenses === 1 ? 'expense' : 'expenses' }}</small></div>
              <strong class="negative-amount">{{ profiles.money(-balance.outstanding) }}</strong>
              <button class="button secondary compact" (click)="markCardPaid(balance.card.id!)">Pay and deduct</button>
            </div>
          }
        </section>
      }

      <section class="section-block card">
        <div class="section-heading"><h2>Spending by category</h2></div>
        <div class="category-list">
          @for (category of categories; track category) {
            @if (data.categoryTotals[category]) {
              <div>
                <span>{{ category }}</span>
                <div class="category-bar"><i [style.width.%]="categoryShare(category, data)"></i></div>
                <strong>{{ profiles.money(data.categoryTotals[category]) }}</strong>
              </div>
            }
          }
        </div>
      </section>
    }

    <section class="section-block">
      <div class="section-heading">
        <h2>Monthly investments</h2>
        <span>{{ checklistProgress() }}% complete</span>
      </div>
      <div class="card checklist-card">
        <div class="progress-bar"><i [style.width.%]="checklistProgress()"></i></div>
        @for (item of checklist(); track item.id) {
          <label class="check-row" [class.completed]="item.completed">
            <input type="checkbox" [checked]="item.completed" (change)="toggleItem(item, $event)" />
            <span><strong>{{ item.title }}</strong><small>{{ profiles.money(item.targetAmount) }} {{ item.completedAt ? '· Done ' + dateLabel(item.completedAt) : '' }}</small></span>
          </label>
        }
        <form class="add-task-form" (ngSubmit)="addTask()">
          <input name="task-title" [(ngModel)]="taskTitle" required placeholder="One-off monthly task" />
          <input name="task-amount" type="number" min="0" [(ngModel)]="taskAmount" required placeholder="Amount" inputmode="decimal" />
          <button class="button secondary" type="submit">Add</button>
        </form>
      </div>
    </section>

    <section class="section-block">
      <div class="section-heading"><h2>Recent expenses</h2></div>
      <div class="card expense-list">
        @for (expense of snapshot()?.expenses ?? []; track expense.id) {
          <div class="expense-row">
            <div class="expense-icon">{{ expense.category.slice(0, 1) }}</div>
            <div><strong>{{ expense.category }}</strong><small>{{ expense.note || expense.paymentMethod }}{{ expense.cardId ? ' · ' + cardName(expense.cardId) : '' }} · {{ dateLabel(expense.date) }}{{ expense.cardId ? (expense.cardPaidAt ? ' · Paid' : ' · Due') : '' }}</small></div>
            <strong class="negative-amount">{{ profiles.money(-expense.amount) }}</strong>
          </div>
        } @empty {
          <p class="empty-state">No expenses this month.</p>
        }
      </div>
    </section>

    @if (showExpense()) {
      <div class="modal-backdrop" (click)="closeExpense($event)">
        <section class="modal-sheet" role="dialog" aria-modal="true" aria-labelledby="expense-title">
          <div class="modal-handle"></div>
          <div class="section-heading"><h2 id="expense-title">Add expense</h2><button class="icon-button" (click)="showExpense.set(false)" aria-label="Close">×</button></div>
          <form #expenseForm="ngForm" (ngSubmit)="saveExpense()">
            <label>Amount
              <input name="amount" type="number" min="0.01" step="0.01" [(ngModel)]="expenseAmount" required inputmode="decimal" autofocus />
            </label>
            <div class="two-column">
              <label>Category
                <select name="category" [(ngModel)]="expenseCategory">
                  @for (category of categories; track category) { <option [value]="category">{{ category }}</option> }
                </select>
              </label>
              <label>Date
                <input name="date" type="date" [(ngModel)]="expenseDate" required />
              </label>
            </div>
            <label>Payment
              <select name="payment" [(ngModel)]="paymentSelection">
                <option value="UPI">UPI</option>
                <option value="Cash">Cash</option>
                @for (card of cards(); track card.id) { <option [value]="'card:' + card.id">{{ card.name }}</option> }
              </select>
            </label>
            <label>Note <span class="muted">(optional)</span>
              <input name="note" [(ngModel)]="expenseNote" placeholder="What was it for?" maxlength="120" />
            </label>
            <button class="button primary full-width" [disabled]="expenseForm.invalid || saving()"> {{ saving() ? 'Saving…' : 'Save expense' }}</button>
          </form>
        </section>
      </div>
    }
  `,
})
export class FinanceComponent implements OnInit {
  readonly profiles = inject(ProfileService);
  private readonly finance = inject(FinanceService);
  private readonly savings = inject(SavingsService);
  private readonly cardService = inject(CardsService);
  private readonly route = inject(ActivatedRoute);
  readonly snapshot = signal<FinanceSnapshot | null>(null);
  readonly checklist = signal<SavingsChecklistItem[]>([]);
  readonly cards = signal<CreditCard[]>([]);
  readonly cardBalances = signal<CardBalance[]>([]);
  readonly error = signal('');
  readonly showExpense = signal(false);
  readonly saving = signal(false);
  readonly categories: ExpenseCategory[] = ['Food', 'Travel', 'Shopping', 'Bills', 'Entertainment', 'Other'];
  expenseAmount = 0;
  expenseCategory: ExpenseCategory = 'Food';
  expenseDate = localDate();
  paymentSelection = 'UPI';
  expenseNote = '';
  taskTitle = '';
  taskAmount = 0;

  ngOnInit(): void {
    this.showExpense.set(this.route.snapshot.queryParamMap.get('add') === '1');
    void this.load();
  }

  async load(): Promise<void> {
    try {
      await this.profiles.load();
      const [snapshot, checklist, cards, cardBalances] = await Promise.all([
        this.finance.snapshot(),
        this.savings.items(),
        this.cardService.list(),
        this.cardService.balances(),
      ]);
      this.snapshot.set(snapshot);
      this.checklist.set(checklist);
      this.cards.set(cards);
      this.cardBalances.set(cardBalances);
    } catch (error) {
      this.error.set(this.message(error));
    }
  }

  cardName(cardId: number): string {
    return this.cards().find((card) => card.id === cardId)?.name ?? 'Card';
  }

  async markCardPaid(cardId: number): Promise<void> {
    const balance = this.cardBalances().find((item) => item.card.id === cardId);
    if (balance && !window.confirm(`Mark ${balance.card.name} payment of ${this.profiles.money(balance.outstanding)} paid? This will deduct it from this month's budget.`)) return;
    try {
      await this.cardService.markPaid(cardId);
      await this.load();
    } catch (error) {
      this.error.set(this.message(error));
    }
  }

  categoryShare(category: string, snapshot: FinanceSnapshot): number {
    const max = Math.max(...Object.values(snapshot.categoryTotals), 1);
    return ((snapshot.categoryTotals[category] ?? 0) / max) * 100;
  }

  checklistProgress(): number {
    const items = this.checklist();
    if (!items.length) return 100;
    return Math.round((items.filter((item) => item.completed).length / items.length) * 100);
  }

  async toggleItem(item: SavingsChecklistItem, event: Event): Promise<void> {
    try {
      await this.savings.toggle(item.id!, (event.target as HTMLInputElement).checked);
      this.checklist.set(await this.savings.items());
    } catch (error) {
      this.error.set(this.message(error));
    }
  }

  async addTask(): Promise<void> {
    try {
      await this.savings.add(this.taskTitle, this.taskAmount);
      this.taskTitle = '';
      this.taskAmount = 0;
      this.checklist.set(await this.savings.items());
    } catch (error) {
      this.error.set(this.message(error));
    }
  }

  async saveExpense(): Promise<void> {
    this.saving.set(true);
    this.error.set('');
    try {
      const cardId = this.paymentSelection.startsWith('card:')
        ? Number(this.paymentSelection.slice(5))
        : undefined;
      const paymentMethod: PaymentMethod = cardId ? 'Credit Card' : this.paymentSelection as PaymentMethod;
      await this.finance.addExpense({
        amount: Number(this.expenseAmount),
        category: this.expenseCategory,
        paymentMethod,
        cardId,
        date: this.expenseDate,
        note: this.expenseNote.trim(),
      });
      this.showExpense.set(false);
      this.expenseAmount = 0;
      this.expenseNote = '';
      await this.load();
    } catch (error) {
      this.error.set(this.message(error));
    } finally {
      this.saving.set(false);
    }
  }

  closeExpense(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.showExpense.set(false);
  }

  dateLabel(value: string): string {
    return new Date(value.length === 10 ? `${value}T12:00:00` : value).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
    });
  }

  private message(error: unknown): string {
    return error instanceof Error ? error.message : 'Finance operation failed.';
  }
}
