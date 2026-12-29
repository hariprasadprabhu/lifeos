import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { CardsService } from '../core/cards.service';
import { localDate, monthKey } from '../core/date.util';
import { FinanceService, FinanceSnapshot, MonthCloseSummary, SavingsService } from '../core/finance.service';
import { DailyBudgetAiService } from '../core/daily-budget-ai.service';
import { CardBalance, CreditCard, Expense, ExpenseCategory, IncomeEntry, IncomeType, PaymentMethod, SavingsChecklistItem } from '../core/models';
import { ProfileService } from '../core/profile.service';

@Component({
  selector: 'app-finance',
  imports: [FormsModule, RouterLink],
  template: `
    <section class="page-heading">
      <div><p class="eyebrow">MONEY</p><h1>Finance</h1></div>
      <div class="finance-actions">
        <label class="month-picker">Month<input type="month" name="view-month" [ngModel]="selectedMonth" (ngModelChange)="changeMonth($event)" /></label>
        @if (isHistoricalMonth()) {
          <button class="button secondary compact editing-toggle" [class.enabled]="pastEditingEnabled()" (click)="togglePastEditing()">
            {{ pastEditingEnabled() ? 'Lock editing' : 'Enable editing' }}
          </button>
        }
        <button class="button secondary compact" (click)="openIncome()" [disabled]="!canEdit()">+ Income</button>
        <button class="button secondary compact" (click)="openSavingsTarget()" [disabled]="!canEdit()">Savings target</button>
        <button class="button primary compact" (click)="openExpense()" [disabled]="!canEdit()">+ Expense</button>
      </div>
    </section>

    @if (profiles.profile()?.financialGoals?.length) {
      <section class="card future-goals-card">
        <div class="section-heading"><h2>Future purchase goals</h2><a routerLink="/settings" class="text-button">Edit</a></div>
        @for (goal of profiles.profile()!.financialGoals; track goal.id) {
          <div class="future-goal-row">
            <div><strong>{{ goal.name }}</strong><small>{{ goal.targetYears }} years · {{ profiles.money(goal.savedAmount) }} saved</small></div>
            <strong>{{ profiles.money(goalMonthlySaving(goal)) }} / month</strong>
            <div class="progress-bar"><i [style.width.%]="goalProgress(goal)"></i></div>
          </div>
        }
      </section>
    }

    @if (error()) { <p class="error-banner">{{ error() }}</p> }
    @if (pendingClose(); as summary) {
      <section class="card closeout-review-banner">
        <div><strong>Reviewing {{ summary.previousMonthLabel }}</strong><span>Add or edit missed expenses, then close the month.</span></div>
        <button class="button primary compact" (click)="closePreviousMonth()">Close {{ summary.previousMonthLabel }}</button>
      </section>
    }
    @if (isHistoricalMonth() && !pastEditingEnabled()) {
      <p class="read-only-banner">Viewing {{ monthLabel(selectedMonth) }} in read-only mode. Select “Enable editing” to make changes.</p>
    }
    @if (snapshot(); as data) {
      <section class="overview-grid">
        <article class="card finance-stat">
          <span>Total spent</span><strong class="negative-amount">{{ profiles.money(-data.totalSpent) }}</strong>
          <small>Cash, UPI, and unpaid card purchases</small>
        </article>
        <article class="card finance-stat">
          <span>Total corpus</span><strong>{{ profiles.money(data.monthSpendable) }}</strong>
          <small>Income minus fixed bills and goal transfers</small>
        </article>
        <article class="card finance-stat accent-stat">
          <span>Corpus remaining</span><strong>{{ profiles.money(data.corpusBalance) }}</strong>
          <small>{{ profiles.money(data.monthlySavingsTarget) }} minimum floor · {{ data.remainingDays }} days left</small>
        </article>
        <article class="card finance-stat">
          <span>Daily safe limit</span><strong>{{ profiles.money(data.dailyLimit) }}</strong>
          <small>{{ profiles.money(data.dailyLimit - data.todaySpent) }} available today</small>
        </article>
      </section>

      <section class="card savings-plan-card">
        <div class="section-heading"><h2>Savings-first plan</h2><span>{{ profiles.money(data.monthlySavingsTarget) }} end-of-month floor</span></div>
        <div class="savings-plan-grid">
          <div><span>Recommended today</span><strong>{{ profiles.money(recommendedRemaining(data)) }}</strong><small>20% reserve for extra saving</small></div>
          <div><span>Unused yesterday</span><strong>{{ profiles.money(data.unusedYesterdayBudget) }}</strong><small>Move this to savings if possible</small></div>
          <div><span>Safe spending left</span><strong>{{ profiles.money(data.remainingPool) }}</strong><small>Above the {{ profiles.money(data.monthlySavingsTarget) }} corpus floor</small></div>
        </div>
        @if (budgetAi.plan(); as plan) {
          <div class="ai-budget-plan">
            <div><span>AI plan for today{{ planAge() }}</span><strong>{{ profiles.money(plan.recommendedToday) }}</strong></div>
            <p>{{ plan.rationale }}</p>
            <ul>
              @for (action of plan.actions; track action) { <li>{{ action }}</li> }
            </ul>
          </div>
        } @else if (budgetAi.planning()) {
          <p class="savings-plan-note">AI is recalculating today's spending plan…</p>
        } @else if (budgetAi.error()) {
          <p class="error-banner">{{ budgetAi.error() }}</p>
        }
        @if (data.savingsShortfall > 0) {
          <p class="error-banner">Income is {{ profiles.money(data.savingsShortfall) }} short of bills and savings targets.</p>
        } @else {
          <p class="savings-plan-note">Spend only on planned needs. Any amount below the recommended cap becomes extra savings.</p>
        }
      </section>

      @if (data.previousMonthIncome || data.previousMonthSpent) {
        <section class="card previous-month-card">
          <div><span>Previous month closed</span><strong>{{ data.previousMonthLabel }}</strong></div>
          <div><span>Income</span><strong>{{ profiles.money(data.previousMonthIncome) }}</strong></div>
          <div><span>Total spent</span><strong class="negative-amount">{{ profiles.money(-data.previousMonthSpent) }}</strong></div>
        </section>
      }

      <section class="section-block card income-section">
        <div class="section-heading"><h2>Income this month</h2><strong>{{ profiles.money(data.monthlyIncome) }}</strong></div>
        @for (income of data.incomeEntries; track income.id) {
          <div class="income-row">
            <div><strong>{{ income.type }}</strong><small>{{ income.note || monthLabel(income.month) }}</small></div>
            <strong>{{ profiles.money(income.amount) }}</strong>
            <button class="text-button" (click)="openIncome(income)" [disabled]="!canEdit()">Edit</button>
            <button class="icon-button" (click)="deleteIncome(income)" [disabled]="!canEdit()" aria-label="Delete income">×</button>
          </div>
        } @empty {
          <p class="empty-state">No income recorded for {{ monthLabel(selectedMonth) }}. Add Salary, Bonus, Share profit, or Other income.</p>
        }

      </section>

      @if (dueCardBalances().length) {
        <section class="card card-reminder">
          <div class="section-heading"><h2>Card payments pending</h2><span>Not deducted yet</span></div>
          @for (balance of dueCardBalances(); track balance.card.id) {
            <div class="card-balance-row">
              <div><strong>{{ balance.card.name }}</strong><small>{{ balance.unpaidExpenses }} unpaid {{ balance.unpaidExpenses === 1 ? 'expense' : 'expenses' }}</small></div>
              <strong class="negative-amount">{{ profiles.money(-balance.outstanding) }}</strong>
              <a class="button secondary compact" routerLink="/cards">Pay bill</a>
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
            <input type="checkbox" [checked]="item.completed" [disabled]="!canEdit()" (change)="toggleItem(item, $event)" />
            <span><strong>{{ item.title }}</strong><small>{{ profiles.money(item.targetAmount) }} {{ item.completedAt ? '· Done ' + dateLabel(item.completedAt) : '' }}</small></span>
          </label>
        }
        <form class="add-task-form" (ngSubmit)="addTask()">
          <input name="task-title" [(ngModel)]="taskTitle" required placeholder="One-off monthly task" [disabled]="!canEdit()" />
          <input name="task-amount" type="number" min="0" [(ngModel)]="taskAmount" required placeholder="Amount" inputmode="decimal" [disabled]="!canEdit()" />
          <button class="button secondary" type="submit" [disabled]="!canEdit()">Add</button>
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
            <button class="text-button" (click)="openExpense(expense)" [disabled]="!canEdit()">Edit</button>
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
          <div class="section-heading"><h2 id="expense-title">{{ editingExpenseId ? 'Edit expense' : 'Add expense' }}</h2><button class="icon-button" (click)="closeExpenseSheet()" aria-label="Close">×</button></div>
          <form #expenseForm="ngForm" (ngSubmit)="saveExpense()">
            <label>Amount
              <input name="amount" type="number" min="0.01" step="0.01" [(ngModel)]="expenseAmount" required inputmode="decimal" autofocus />
              @if (snapshot(); as data) {
                <small class="spend-warning">Recommended remaining today: {{ profiles.money(recommendedRemaining(data)) }}</small>
              }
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
                <optgroup label="Credit Card">
                  @for (card of cards(); track card.id) {
                    <option [value]="'card:' + card.id">{{ card.name }}{{ card.lastFour ? ' •••• ' + card.lastFour : '' }}</option>
                  }
                  @empty {
                    <option disabled>No cards saved</option>
                  }
                </optgroup>
              </select>
            </label>
            @if (!cards().length) {
              <p class="form-note">Add a card first from <a class="text-button" routerLink="/cards" (click)="closeExpenseSheet()">Cards</a>.</p>
            }
            <label>Note <span class="muted">(optional)</span>
              <input name="note" [(ngModel)]="expenseNote" placeholder="What was it for?" maxlength="120" />
            </label>
            <button class="button primary full-width" [disabled]="expenseForm.invalid || saving()"> {{ saving() ? 'Saving…' : 'Save expense' }}</button>
          </form>
        </section>
      </div>
    }

    @if (showIncome()) {
      <div class="modal-backdrop" (click)="closeIncome($event)">
        <section class="modal-sheet" role="dialog" aria-modal="true" aria-labelledby="income-title">
          <div class="modal-handle"></div>
          <div class="section-heading"><h2 id="income-title">{{ editingIncomeId ? 'Edit income' : 'Add income' }}</h2><button class="icon-button" (click)="closeIncomeSheet()" aria-label="Close">×</button></div>
          <form #incomeForm="ngForm" (ngSubmit)="saveIncome()">
            <div class="two-column">
              <label>Month<input name="income-month" type="month" [(ngModel)]="incomeMonth" required /></label>
              <label>Type
                <select name="income-type" [(ngModel)]="incomeType">
                  @for (type of incomeTypes; track type) { <option [value]="type">{{ type }}</option> }
                </select>
              </label>
            </div>
            <label>Amount<input name="income-amount" type="number" min="0.01" step="0.01" [(ngModel)]="incomeAmount" required inputmode="decimal" /></label>
            <label>Note <span class="muted">(optional)</span><input name="income-note" [(ngModel)]="incomeNote" placeholder="Salary, project bonus, dividends…" maxlength="120" /></label>
            <p class="muted form-note">Every income entry adds to this month's available income.</p>
            <button class="button primary full-width" [disabled]="incomeForm.invalid || savingIncome()">{{ savingIncome() ? 'Saving…' : editingIncomeId ? 'Update income' : 'Add income' }}</button>
          </form>
        </section>
      </div>
    }

    @if (showSavingsTarget()) {
      <div class="modal-backdrop" (click)="closeSavingsTarget($event)">
        <section class="modal-sheet" role="dialog" aria-modal="true" aria-labelledby="savings-title">
          <div class="modal-handle"></div>
          <div class="section-heading"><h2 id="savings-title">Monthly savings target</h2><button class="icon-button" (click)="showSavingsTarget.set(false)" aria-label="Close">×</button></div>
          <p class="muted">This amount remains as a minimum corpus floor at month end. It is not deducted from the total corpus.</p>
          <form #targetForm="ngForm" (ngSubmit)="saveSavingsTarget()">
            <label>Target amount
              <input name="savings-target" type="number" min="0" step="100" [(ngModel)]="savingsTarget" required inputmode="decimal" autofocus />
            </label>
            <button class="button primary full-width" [disabled]="targetForm.invalid || savingTarget()">{{ savingTarget() ? 'Saving…' : 'Save target and recalculate' }}</button>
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
  readonly budgetAi = inject(DailyBudgetAiService);
  private readonly route = inject(ActivatedRoute);
  readonly snapshot = signal<FinanceSnapshot | null>(null);
  readonly checklist = signal<SavingsChecklistItem[]>([]);
  readonly cards = signal<CreditCard[]>([]);
  readonly cardBalances = signal<CardBalance[]>([]);
  readonly error = signal('');
  readonly showExpense = signal(false);
  readonly saving = signal(false);
  readonly showIncome = signal(false);
  readonly savingIncome = signal(false);
  readonly showSavingsTarget = signal(false);
  readonly savingTarget = signal(false);
  readonly pendingClose = signal<MonthCloseSummary | null>(null);
  readonly pastEditingEnabled = signal(false);
  readonly categories: ExpenseCategory[] = ['Food', 'Travel', 'Shopping', 'Bills', 'Entertainment', 'Other'];
  expenseAmount = 0;
  expenseCategory: ExpenseCategory = 'Food';
  expenseDate = localDate();
  paymentSelection = 'UPI';
  expenseNote = '';
  editingExpenseId: number | undefined;
  selectedMonth = monthKey();
  editingIncomeId: number | undefined;
  incomeMonth = monthKey();
  incomeType: IncomeType = 'Salary';
  incomeAmount = 0;
  incomeNote = '';
  readonly incomeTypes: IncomeType[] = ['Salary', 'Bonus', 'Share profit', 'Other'];
  taskTitle = '';
  taskAmount = 0;
  savingsTarget = 0;

  ngOnInit(): void {
    const reviewMonth = this.route.snapshot.queryParamMap.get('month');
    if (reviewMonth) this.selectedMonth = reviewMonth;
    this.showExpense.set(this.route.snapshot.queryParamMap.get('add') === '1');
    void this.load();
  }

  async load(): Promise<void> {
    try {
      await this.profiles.load();
      const [snapshot, checklist, cards, cardBalances] = await Promise.all([
        this.finance.snapshot(this.monthReference()),
        this.savings.items(this.monthReference()),
        this.cardService.list(),
        this.cardService.balances(),
      ]);
      this.snapshot.set(snapshot);
      this.checklist.set(checklist);
      this.cards.set(cards);
      this.cardBalances.set(cardBalances);
      if (this.route.snapshot.queryParamMap.get('closeout') === '1') {
        this.pendingClose.set(await this.finance.pendingMonthClose());
      }
    } catch (error) {
      this.error.set(this.message(error));
    }
  }

  async changeMonth(month: string): Promise<void> {
    if (!month) return;
    this.selectedMonth = month;
    this.pastEditingEnabled.set(false);
    await this.load();
  }

  isHistoricalMonth(): boolean {
    return this.selectedMonth !== monthKey();
  }

  canEdit(): boolean {
    return !this.isHistoricalMonth() || this.pastEditingEnabled();
  }

  togglePastEditing(): void {
    if (this.pastEditingEnabled()) {
      this.pastEditingEnabled.set(false);
      this.closeExpenseSheet();
      this.closeIncomeSheet();
      return;
    }
    if (!window.confirm(`Enable editing for ${this.monthLabel(this.selectedMonth)}? Changes will update that month's stored records.`)) return;
    this.pastEditingEnabled.set(true);
  }

  async closePreviousMonth(): Promise<void> {
    await this.finance.closeMonth();
    this.pendingClose.set(null);
    this.selectedMonth = monthKey();
    this.pastEditingEnabled.set(false);
    await this.load();
  }

  cardName(cardId: number): string {
    return this.cards().find((card) => card.id === cardId)?.name ?? 'Card';
  }

  dueCardBalances(): CardBalance[] {
    return this.cardBalances().filter((balance) => balance.outstanding > 0);
  }

  async markCardPaid(cardId: number): Promise<void> {
    if (!this.canEdit()) return;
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

  recommendedRemaining(snapshot: FinanceSnapshot): number {
    const aiRemaining = this.budgetAi.plan()?.recommendedToday;
    return Math.max(
      0,
      Math.min(snapshot.conservativeDailyLimit - snapshot.todaySpent, aiRemaining ?? Number.POSITIVE_INFINITY),
    );
  }

  goalMonthlySaving(goal: {
    targetAmount: number;
    savedAmount: number;
    targetYears: number;
  }): number {
    return (
      Math.max(0, goal.targetAmount - goal.savedAmount) /
      Math.max(1, goal.targetYears * 12)
    );
  }

  goalProgress(goal: { targetAmount: number; savedAmount: number }): number {
    return Math.min(100, (goal.savedAmount / Math.max(1, goal.targetAmount)) * 100);
  }

  checklistProgress(): number {
    const items = this.checklist();
    if (!items.length) return 100;
    return Math.round((items.filter((item) => item.completed).length / items.length) * 100);
  }

  async toggleItem(item: SavingsChecklistItem, event: Event): Promise<void> {
    if (!this.canEdit()) {
      await this.load();
      return;
    }
    try {
      await this.savings.toggle(item.id!, (event.target as HTMLInputElement).checked);
      this.checklist.set(await this.savings.items(this.monthReference()));
    } catch (error) {
      this.error.set(this.message(error));
    }
  }

  async addTask(): Promise<void> {
    if (!this.canEdit()) return;
    try {
      await this.savings.add(this.taskTitle, this.taskAmount, this.monthReference());
      this.taskTitle = '';
      this.taskAmount = 0;
      this.checklist.set(await this.savings.items(this.monthReference()));
    } catch (error) {
      this.error.set(this.message(error));
    }
  }

  async saveExpense(): Promise<void> {
    if (!this.canEdit()) return;
    if (
      this.selectedMonth === monthKey() &&
      this.snapshot() &&
      this.editingExpenseId === undefined &&
      Number(this.expenseAmount) >
        this.recommendedRemaining(this.snapshot()!) &&
      !window.confirm(
        `This expense is above today's savings-first limit. Spend ${this.profiles.money(Number(this.expenseAmount))} anyway?`,
      )
    ) {
      return;
    }
    this.saving.set(true);
    this.error.set('');
    try {
      const cardId = this.paymentSelection.startsWith('card:')
        ? Number(this.paymentSelection.slice(5))
        : undefined;
      const paymentMethod: PaymentMethod = cardId ? 'Credit Card' : this.paymentSelection as PaymentMethod;
      const value = {
        amount: Number(this.expenseAmount),
        category: this.expenseCategory,
        paymentMethod,
        cardId,
        date: this.expenseDate,
        note: this.expenseNote.trim(),
      };
      if (this.editingExpenseId !== undefined) {
        await this.finance.updateExpense(this.editingExpenseId, value);
      } else {
        await this.finance.addExpense(value);
      }
      this.showExpense.set(false);
      this.resetExpense();
      await this.load();
      this.budgetAi.markDirty();
    } catch (error) {
      this.error.set(this.message(error));
    } finally {
      this.saving.set(false);
    }
  }

  closeExpense(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.closeExpenseSheet();
  }

  openExpense(expense?: Expense): void {
    if (!this.canEdit()) return;
    this.editingExpenseId = expense?.id;
    this.expenseAmount = expense?.amount ?? 0;
    this.expenseCategory = expense?.category ?? 'Food';
    this.expenseDate = expense?.date ?? this.defaultExpenseDate();
    this.paymentSelection = expense?.cardId ? `card:${expense.cardId}` : expense?.paymentMethod ?? 'UPI';
    this.expenseNote = expense?.note ?? '';
    this.showExpense.set(true);
  }

  closeExpenseSheet(): void {
    this.showExpense.set(false);
    this.resetExpense();
  }

  openIncome(income?: IncomeEntry): void {
    if (!this.canEdit()) return;
    this.editingIncomeId = income?.id;
    this.incomeMonth = income?.month ?? this.selectedMonth;
    this.incomeType = income?.type ?? 'Salary';
    this.incomeAmount = income?.amount ?? 0;
    this.incomeNote = income?.note ?? '';
    this.showIncome.set(true);
  }

  closeIncome(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.closeIncomeSheet();
  }

  closeIncomeSheet(): void {
    this.showIncome.set(false);
    this.editingIncomeId = undefined;
  }

  openSavingsTarget(): void {
    if (!this.canEdit()) return;
    this.savingsTarget = this.profiles.profile()?.monthlySavingsTarget ?? 0;
    this.showSavingsTarget.set(true);
  }

  closeSavingsTarget(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.showSavingsTarget.set(false);
  }

  async saveSavingsTarget(): Promise<void> {
    const profile = this.profiles.profile();
    if (!profile || !this.canEdit()) return;
    this.savingTarget.set(true);
    this.error.set('');
    try {
      await this.profiles.save({
        ...profile,
        monthlySavingsTarget: Math.max(0, Number(this.savingsTarget) || 0),
      });
      this.showSavingsTarget.set(false);
      await this.load();
      this.budgetAi.markDirty();
    } catch (error) {
      this.error.set(this.message(error));
    } finally {
      this.savingTarget.set(false);
    }
  }

  async saveIncome(): Promise<void> {
    if (!this.canEdit()) return;
    this.savingIncome.set(true);
    this.error.set('');
    try {
      await this.finance.saveIncome(
        { month: this.incomeMonth, type: this.incomeType, amount: Number(this.incomeAmount), note: this.incomeNote },
        this.editingIncomeId,
      );
      this.selectedMonth = this.incomeMonth;
      this.closeIncomeSheet();
      this.incomeAmount = 0;
      this.incomeNote = '';
      await this.load();
      this.budgetAi.markDirty();
    } catch (error) {
      this.error.set(this.message(error));
    } finally {
      this.savingIncome.set(false);
    }
  }

  async deleteIncome(income: IncomeEntry): Promise<void> {
    if (!this.canEdit()) return;
    if (income.id === undefined || !window.confirm(`Delete this ${income.type.toLowerCase()} entry?`)) return;
    try {
      await this.finance.deleteIncome(income.id);
      await this.load();
      this.budgetAi.markDirty();
    } catch (error) {
      this.error.set(this.message(error));
    }
  }

  dateLabel(value: string): string {
    return new Date(value.length === 10 ? `${value}T12:00:00` : value).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
    });
  }

  monthLabel(value: string): string {
    const [year, month] = value.split('-').map(Number);
    return new Date(year, month - 1, 1).toLocaleDateString('en-IN', {
      month: 'long',
      year: 'numeric',
    });
  }

  private message(error: unknown): string {
    return error instanceof Error ? error.message : 'Finance operation failed.';
  }

  planAge(): string {
    const updatedAt = this.budgetAi.updatedAt();
    if (updatedAt === null) return '';
    return ` · updated ${new Date(updatedAt).toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit',
    })}`;
  }

  private monthReference(): Date {
    const [year, month] = this.selectedMonth.split('-').map(Number);
    const current = monthKey();
    if (this.selectedMonth === current) return new Date();
    return this.selectedMonth < current
      ? new Date(year, month, 0, 12)
      : new Date(year, month - 1, 1, 12);
  }

  private defaultExpenseDate(): string {
    const [year, month] = this.selectedMonth.split('-').map(Number);
    if (this.selectedMonth === monthKey()) return localDate();
    return localDate(new Date(year, month, 0));
  }

  private resetExpense(): void {
    this.editingExpenseId = undefined;
    this.expenseAmount = 0;
    this.expenseNote = '';
    this.expenseCategory = 'Food';
    this.expenseDate = this.defaultExpenseDate();
    this.paymentSelection = 'UPI';
  }
}
