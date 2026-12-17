import type {
  DriveSyncState,
  LocalCalfChange,
  LocalCowChange,
  LocalExpenseChange,
  LocalIncomeChange,
  LocalInvestmentChange,
  LocalMilkChange,
  UserRole,
} from '../types';

const COWS_KEY = 'finca_el_retiro_cows_v1';
const CALVES_KEY = 'finca_el_retiro_calves_v1';
const MILK_KEY = 'finca_el_retiro_milk_v1';
const EXPENSES_KEY = 'finca_el_retiro_expenses_v1';
const INCOMES_KEY = 'finca_el_retiro_incomes_v1';
const INVESTMENTS_KEY = 'finca_el_retiro_investments_v1';
const SYNC_KEY = 'finca_el_retiro_sync_v1';
const ROLE_KEY = 'finca_el_retiro_role_v1';

export const OWNER_ACCESS_CODE = '2483193';

const DEFAULT_SYNC_STATE: DriveSyncState = {
  milkPendingSync: false,
  cowsPendingSync: false,
  calvesPendingSync: false,
  expensesPendingSync: false,
  incomesPendingSync: false,
  investmentsPendingSync: false,
};

export function createRecordId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function loadLocalCowChanges(): LocalCowChange[] {
  try {
    const raw = localStorage.getItem(COWS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => ({
      ...item,
      action: item.action === 'delete' ? 'delete' : 'upsert',
    }));
  } catch {
    return [];
  }
}

export function saveLocalCowChanges(changes: LocalCowChange[]): void {
  if (changes.length === 0) {
    localStorage.removeItem(COWS_KEY);
    return;
  }
  localStorage.setItem(COWS_KEY, JSON.stringify(changes));
}

export function clearLocalCowChanges(): void {
  localStorage.removeItem(COWS_KEY);
}

export function loadLocalCalfChanges(): LocalCalfChange[] {
  try {
    const raw = localStorage.getItem(CALVES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => ({
      ...item,
      action: item.action === 'delete' ? 'delete' : 'upsert',
    }));
  } catch {
    return [];
  }
}

export function saveLocalCalfChanges(changes: LocalCalfChange[]): void {
  if (changes.length === 0) {
    localStorage.removeItem(CALVES_KEY);
    return;
  }
  localStorage.setItem(CALVES_KEY, JSON.stringify(changes));
}

export function clearLocalCalfChanges(): void {
  localStorage.removeItem(CALVES_KEY);
}

export function loadLocalMilkChanges(): LocalMilkChange[] {
  try {
    const raw = localStorage.getItem(MILK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => ({
      ...item,
      action: item.action === 'delete' ? 'delete' : 'upsert',
    }));
  } catch {
    return [];
  }
}

export function saveLocalMilkChanges(changes: LocalMilkChange[]): void {
  if (changes.length === 0) {
    localStorage.removeItem(MILK_KEY);
    return;
  }
  localStorage.setItem(MILK_KEY, JSON.stringify(changes));
}

export function clearLocalMilkChanges(): void {
  localStorage.removeItem(MILK_KEY);
}

export function loadLocalExpenseChanges(): LocalExpenseChange[] {
  try {
    const raw = localStorage.getItem(EXPENSES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => ({
      ...item,
      action: item.action === 'delete' ? 'delete' : 'upsert',
    }));
  } catch {
    return [];
  }
}

export function saveLocalExpenseChanges(changes: LocalExpenseChange[]): void {
  if (changes.length === 0) {
    localStorage.removeItem(EXPENSES_KEY);
    return;
  }
  localStorage.setItem(EXPENSES_KEY, JSON.stringify(changes));
}

export function clearLocalExpenseChanges(): void {
  localStorage.removeItem(EXPENSES_KEY);
}

export function loadLocalIncomeChanges(): LocalIncomeChange[] {
  try {
    const raw = localStorage.getItem(INCOMES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => ({
      ...item,
      action: item.action === 'delete' ? 'delete' : 'upsert',
    }));
  } catch {
    return [];
  }
}

export function saveLocalIncomeChanges(changes: LocalIncomeChange[]): void {
  if (changes.length === 0) {
    localStorage.removeItem(INCOMES_KEY);
    return;
  }
  localStorage.setItem(INCOMES_KEY, JSON.stringify(changes));
}

export function clearLocalIncomeChanges(): void {
  localStorage.removeItem(INCOMES_KEY);
}

export function loadLocalInvestmentChanges(): LocalInvestmentChange[] {
  try {
    const raw = localStorage.getItem(INVESTMENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => ({
      ...item,
      action: item.action === 'delete' ? 'delete' : 'upsert',
    }));
  } catch {
    return [];
  }
}

export function saveLocalInvestmentChanges(
  changes: LocalInvestmentChange[]
): void {
  if (changes.length === 0) {
    localStorage.removeItem(INVESTMENTS_KEY);
    return;
  }
  localStorage.setItem(INVESTMENTS_KEY, JSON.stringify(changes));
}

export function clearLocalInvestmentChanges(): void {
  localStorage.removeItem(INVESTMENTS_KEY);
}

export function loadSyncState(): DriveSyncState {
  try {
    const raw = localStorage.getItem(SYNC_KEY);
    if (!raw) return {...DEFAULT_SYNC_STATE};
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_SYNC_STATE,
      ...(parsed && typeof parsed === 'object' ? parsed : {}),
    };
  } catch {
    return {...DEFAULT_SYNC_STATE};
  }
}

export function saveSyncState(state: DriveSyncState): void {
  localStorage.setItem(SYNC_KEY, JSON.stringify(state));
}

export function loadUserRole(): UserRole | null {
  try {
    const raw = localStorage.getItem(ROLE_KEY);
    if (raw === 'owner' || raw === 'worker') return raw;
    return null;
  } catch {
    return null;
  }
}

export function saveUserRole(role: UserRole): void {
  localStorage.setItem(ROLE_KEY, role);
}

export const DEFAULT_MILK_PRICE_COP = 2200;
const MILK_PRICE_KEY = 'finca_el_retiro_milk_price_v1';

export function loadSavedMilkPrice(): number {
  try {
    const raw = localStorage.getItem(MILK_PRICE_KEY);
    if (!raw) return DEFAULT_MILK_PRICE_COP;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0
      ? parsed
      : DEFAULT_MILK_PRICE_COP;
  } catch {
    return DEFAULT_MILK_PRICE_COP;
  }
}

export function saveMilkPrice(price: number): void {
  try {
    localStorage.setItem(MILK_PRICE_KEY, String(price));
  } catch {
    // Ignore storage errors
  }
}
