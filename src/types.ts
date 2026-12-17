export interface CowRecord {
  id: string;
  name: string;
  lastCalvingDate: string; // YYYY-MM-DD o '' si no tiene fecha registrada
  createdAt: string;
  updatedAt: string;
}

export interface LocalCowChange {
  id: string;
  action: 'upsert' | 'delete';
  name: string;
  previousName?: string;
  lastCalvingDate: string;
  createdAt: string;
  updatedAt: string;
}

export interface CalfRecord {
  id: string;
  name: string;
  birthDate: string; // YYYY-MM-DD
  motherName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface LocalCalfChange {
  id: string;
  action: 'upsert' | 'delete';
  name: string;
  previousName?: string;
  birthDate: string; // YYYY-MM-DD
  motherName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MilkRecord {
  id: string;
  date: string; // YYYY-MM-DD
  liters: number;
  usesCurrentDate: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LocalMilkChange {
  id: string;
  action: 'upsert' | 'delete';
  date: string; // YYYY-MM-DD
  liters: number;
  usesCurrentDate: boolean;
  previousDate?: string;
  previousLiters?: number;
  createdAt: string;
  updatedAt: string;
}

export type ExpenseCategory =
  | 'Jornal'
  | 'Vacunas'
  | 'Concentrado'
  | 'Vitaminizada'
  | 'Transporte'
  | 'Compra de animales'
  | 'Sal'
  | 'Otra';

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Jornal',
  'Vacunas',
  'Concentrado',
  'Vitaminizada',
  'Transporte',
  'Compra de animales',
  'Sal',
  'Otra',
];

export interface ExpenseRecord {
  id: string;
  date: string; // YYYY-MM-DD
  category: ExpenseCategory;
  customName?: string;
  concept: string; // Nombre final mostrado y guardado en Excel
  amount: number;
  createdAt: string;
  updatedAt: string;
}

export interface LocalExpenseChange {
  id: string;
  action: 'upsert' | 'delete';
  date: string;
  category: ExpenseCategory;
  customName?: string;
  concept: string;
  amount: number;
  createdAt: string;
  updatedAt: string;
}

export type IncomeCategory =
  | 'Venta de leche'
  | 'Venta de animales'
  | 'Venta de queso / derivados'
  | 'Otro';

export const INCOME_CATEGORIES: IncomeCategory[] = [
  'Venta de leche',
  'Venta de animales',
  'Venta de queso / derivados',
  'Otro',
];

export interface IncomeRecord {
  id: string;
  date: string; // YYYY-MM-DD
  category: IncomeCategory;
  customName?: string;
  concept: string; // Nombre final mostrado y guardado en Excel
  amount: number;
  createdAt: string;
  updatedAt: string;
}

export interface LocalIncomeChange {
  id: string;
  action: 'upsert' | 'delete';
  date: string;
  category: IncomeCategory;
  customName?: string;
  concept: string;
  amount: number;
  createdAt: string;
  updatedAt: string;
}

export type InvestmentCategory = 'Maquinaria y equipos' | 'Animales';

export const INVESTMENT_CATEGORIES: InvestmentCategory[] = [
  'Maquinaria y equipos',
  'Animales',
];

export type InvestmentAdjustmentType = 'appreciation' | 'depreciation';

export interface InvestmentRecord {
  id: string;
  date: string; // YYYY-MM-DD (fecha de compra)
  category: InvestmentCategory;
  concept: string;
  purchaseAmount: number;
  adjustmentType: InvestmentAdjustmentType;
  monthlyAdjustment: number;
  createdAt: string;
  updatedAt: string;
}

export interface LocalInvestmentChange {
  id: string;
  action: 'upsert' | 'delete';
  date: string;
  category: InvestmentCategory;
  concept: string;
  purchaseAmount: number;
  adjustmentType: InvestmentAdjustmentType;
  monthlyAdjustment: number;
  createdAt: string;
  updatedAt: string;
}

export interface DriveSyncState {
  bridgeUrl?: string;
  folderId?: string;
  folderWebViewLink?: string;
  milkFileId?: string;
  milkWebViewLink?: string;
  milkOwnerEmail?: string;
  cowsFileId?: string;
  cowsWebViewLink?: string;
  cowsOwnerEmail?: string;
  calvesFileId?: string;
  calvesWebViewLink?: string;
  calvesOwnerEmail?: string;
  expensesFileId?: string;
  expensesWebViewLink?: string;
  expensesOwnerEmail?: string;
  incomesFileId?: string;
  incomesWebViewLink?: string;
  incomesOwnerEmail?: string;
  investmentsFileId?: string;
  investmentsWebViewLink?: string;
  investmentsOwnerEmail?: string;
  lastMilkSyncAt?: string;
  lastCowsSyncAt?: string;
  lastCalvesSyncAt?: string;
  lastExpensesSyncAt?: string;
  lastIncomesSyncAt?: string;
  lastInvestmentsSyncAt?: string;
  milkPendingSync: boolean;
  cowsPendingSync: boolean;
  calvesPendingSync: boolean;
  expensesPendingSync: boolean;
  incomesPendingSync: boolean;
  investmentsPendingSync: boolean;
}

export type UserRole = 'owner' | 'worker';

export type ActiveTab =
  | 'leche'
  | 'vacas'
  | 'gastos'
  | 'inversiones'
  | 'finanzas'
  | 'drive';

export type SyncTarget =
  | 'milk'
  | 'cows'
  | 'calves'
  | 'expenses'
  | 'incomes'
  | 'investments'
  | 'finances'
  | 'both'
  | 'all';
