export type Theme = 'light' | 'dark' | 'system';
export type GeminiModel = 'gemini-3.5-flash-lite' | 'gemini-helium' | 'gemini-3.8-flash';
export type ExpenseCategory =
  | 'Food'
  | 'Travel'
  | 'Shopping'
  | 'Bills'
  | 'Entertainment'
  | 'Other';
export type PaymentMethod = 'UPI' | 'Cash' | 'Credit Card';
export type IncomeType = 'Salary' | 'Bonus' | 'Share profit' | 'Other';

export interface FixedBill {
  id: string;
  name: string;
  amount: number;
}

export interface SavingsGoal {
  id: string;
  name: string;
  targetAmount: number;
}

export interface FinancialGoal {
  id: string;
  name: string;
  targetAmount: number;
  savedAmount: number;
  targetYears: number;
}

export interface Profile {
  id: 'current';
  name: string;
  currency: string;
  monthlySalary: number;
  fixedBills: FixedBill[];
  savingsGoals: SavingsGoal[];
  monthlySavingsTarget: number;
  financialGoals: FinancialGoal[];
  calorieTarget: number;
  proteinTarget: number;
  waterTargetLiters: number;
  geminiApiKey: string;
  geminiModel: GeminiModel;
  theme: Theme;
  createdAt: string;
  updatedAt: string;
}

export interface Expense {
  id?: number;
  amount: number;
  category: ExpenseCategory;
  paymentMethod: PaymentMethod;
  cardId?: number;
  cardPaidAt?: string;
  date: string;
  note: string;
  createdAt: string;
}

export interface IncomeEntry {
  id?: number;
  month: string;
  type: IncomeType;
  amount: number;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface MonthClose {
  month: string;
  closedAt: string;
}

export interface SavingsChecklistItem {
  id?: number;
  goalId?: string;
  month: string;
  title: string;
  targetAmount: number;
  completed: boolean;
  completedAt?: string;
  isAdHoc: boolean;
  createdAt: string;
}

export interface CreditCard {
  id?: number;
  name: string;
  cardholderName: string;
  lastFour: string;
  rewardRate: number;
  rewardUnit: '%' | 'points per 100';
  bestCategories: string[];
  monthlyCap: number;
  creditLimit: number;
  expiryMonth: string;
  offerNotes: string;
  aiCheckedAt?: string;
  aiConfidence: 'high' | 'medium' | 'low' | 'unverified';
  createdAt: string;
}

export interface CardPayment {
  id?: number;
  cardId: number;
  amount: number;
  date: string;
  createdAt: string;
}

export interface CardBalance {
  card: CreditCard;
  outstanding: number;
  unpaidExpenses: number;
  currentMonthSpent: number;
  availableCredit: number;
  utilizationPercent: number;
}

export interface MealNutrition {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface Meal {
  id?: number;
  description: string;
  date: string;
  nutrition: MealNutrition;
  nextMealSuggestion: string;
  estimationNotes?: string;
  createdAt: string;
}

export interface WaterLog {
  id?: number;
  amountMl: number;
  date: string;
  createdAt: string;
}

export type AiReportType = 'monthly-review';

export interface MonthlyReview {
  wentWell: string[];
  improvements: string[];
  patterns: string[];
  leaks: string[];
  savingsPlan: string[];
  habitTweaks: string[];
}

export interface DailyBudgetPlan {
  recommendedToday: number;
  rationale: string;
  actions: string[];
}

export interface CardRecommendation {
  bestCard: string;
  why: string;
  estimatedReward: string;
  tip: string;
}

export interface CardInsight {
  rewardRate: number;
  rewardUnit: '%' | 'points per 100';
  bestCategories: string[];
  monthlyCap: number;
  offerNotes: string;
  confidence: 'high' | 'medium' | 'low';
  verificationNote: string;
}

export interface AiReport {
  id?: number;
  type: AiReportType;
  month: string;
  content: MonthlyReview;
  snapshot?: MonthlyDecisionSnapshot;
  createdAt: string;
}

export interface MonthlyDecisionSnapshot {
  income: number;
  spent: number;
  corpusBalance: number;
  savingsFloor: number;
  overspendingDays: number;
  spendingByCategory: Record<string, number>;
  completedSavings: number;
  missedSavings: number;
}

export interface CoachFeedback {
  id?: number;
  reportId: number;
  month: string;
  comment: string;
  createdAt: string;
}

export interface BackupData {
  version: 5;
  exportedAt: string;
  profile: Profile[];
  expenses: Expense[];
  incomes: IncomeEntry[];
  monthClosures: MonthClose[];
  savingsChecklist: SavingsChecklistItem[];
  creditCards: CreditCard[];
  cardPayments: CardPayment[];
  meals: Meal[];
  waterLogs: WaterLog[];
  aiReports: AiReport[];
  coachFeedback: CoachFeedback[];
}
