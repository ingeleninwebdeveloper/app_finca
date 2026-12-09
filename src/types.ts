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
  | 'Viaje'
  | 'Compra de animales'
  | 'Sal'
  | 'Otra';

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Jornal',
  'Vacunas',
  'Concentrado',
  'Vitaminizada',
  'Viaje',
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
  expensesFileId?: string;
  expensesWebViewLink?: string;
  expensesOwnerEmail?: string;
  lastMilkSyncAt?: string;
  lastCowsSyncAt?: string;
  lastExpensesSyncAt?: string;
  milkPendingSync: boolean;
  cowsPendingSync: boolean;
  expensesPendingSync: boolean;
}

export type UserRole = 'owner' | 'worker';

export type ActiveTab = 'leche' | 'vacas' | 'gastos' | 'drive';

export type SyncTarget = 'milk' | 'cows' | 'expenses' | 'both' | 'all';
