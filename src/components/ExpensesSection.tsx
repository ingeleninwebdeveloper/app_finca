import React, {useMemo, useState} from 'react';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Calendar,
  ChevronDown,
  ChevronUp,
  CloudDownload,
  CloudUpload,
  Download,
  HardDrive,
  Pencil,
  Receipt,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import {
  type DriveSyncState,
  EXPENSE_CATEGORIES,
  type ExpenseCategory,
  type ExpenseRecord,
  INCOME_CATEGORIES,
  type IncomeCategory,
  type IncomeRecord,
  type LocalExpenseChange,
  type LocalIncomeChange,
  type MilkRecord,
} from '../types';
import {
  formatDateSpanish,
  formatDateTimeSpanish,
  formatMonthYearSpanish,
  getCurrentYearMonth,
  getTodayLocalISO,
} from '../lib/dates';
import {loadSavedMilkPrice} from '../lib/storage';

type FormEntryType = 'expense' | 'income';
type HistoryTypeFilter = 'both' | 'income' | 'expense';

interface ExpensesSectionProps {
  isWorkerMode: boolean;
  milkRecords: MilkRecord[];
  driveMilkLoaded: boolean;
  isLoadingDriveMilk: boolean;
  localExpenseChanges: LocalExpenseChange[];
  driveExpenses: ExpenseRecord[];
  driveExpensesLoaded: boolean;
  isLoadingDriveExpenses: boolean;
  localIncomeChanges: LocalIncomeChange[];
  driveIncomes: IncomeRecord[];
  driveIncomesLoaded: boolean;
  isLoadingDriveIncomes: boolean;
  syncState: DriveSyncState;
  isOnline: boolean;
  isSyncing: boolean;
  onOpenFinancialManagement: () => void;
  onSaveLocalExpense: (input: {
    localId?: string;
    date: string;
    category: ExpenseCategory;
    customName?: string;
    concept: string;
    amount: number;
  }) => void;
  onSaveLocalIncome: (input: {
    localId?: string;
    date: string;
    category: IncomeCategory;
    customName?: string;
    concept: string;
    amount: number;
  }) => void;
  onSaveAndUpdateFinances: (input?: {
    kind: 'expense' | 'income';
    localId?: string;
    date: string;
    category: ExpenseCategory | IncomeCategory;
    customName?: string;
    concept: string;
    amount: number;
  }) => void;
  onDeleteLocalExpense: (change: LocalExpenseChange) => void;
  onDeleteDriveExpense: (record: ExpenseRecord) => void;
  onDeleteLocalIncome: (change: LocalIncomeChange) => void;
  onDeleteDriveIncome: (record: IncomeRecord) => void;
  onLoadDriveFinances: () => void;
  onDownloadExpensesExcel: () => void;
  onDownloadIncomesExcel: () => void;
}

function formatCOP(value: number): string {
  const abs = Math.abs(value);
  const formatted = `$${abs.toLocaleString('es-CO', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;
  return value < 0 ? `-${formatted}` : formatted;
}

export const ExpensesSection: React.FC<ExpensesSectionProps> = ({
  isWorkerMode,
  milkRecords,
  driveMilkLoaded,
  isLoadingDriveMilk,
  localExpenseChanges,
  driveExpenses,
  driveExpensesLoaded,
  isLoadingDriveExpenses,
  localIncomeChanges,
  driveIncomes,
  driveIncomesLoaded,
  isLoadingDriveIncomes,
  syncState,
  isOnline,
  isSyncing,
  onOpenFinancialManagement,
  onSaveLocalExpense,
  onSaveLocalIncome,
  onSaveAndUpdateFinances,
  onDeleteLocalExpense,
  onDeleteDriveExpense,
  onDeleteLocalIncome,
  onDeleteDriveIncome,
  onLoadDriveFinances,
  onDownloadExpensesExcel,
  onDownloadIncomesExcel,
}) => {
  const todayISO = getTodayLocalISO();
  const currentMonth = getCurrentYearMonth();

  const [entryType, setEntryType] = useState<FormEntryType>('expense');
  const [editingLocalId, setEditingLocalId] = useState<string | null>(null);
  const [selectedExpenseCategory, setSelectedExpenseCategory] =
    useState<ExpenseCategory | null>(null);
  const [selectedIncomeCategory, setSelectedIncomeCategory] =
    useState<IncomeCategory | null>(null);
  const [customNameInput, setCustomNameInput] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [dateInput, setDateInput] = useState(todayISO);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [historyTypeFilter, setHistoryTypeFilter] =
    useState<HistoryTypeFilter>('both');
  const [searchQuery, setSearchQuery] = useState('');
  const [showDriveHistory, setShowDriveHistory] = useState(false);

  const localExpenseUpserts = useMemo(
    () =>
      [...localExpenseChanges]
        .filter((c) => c.action === 'upsert')
        .sort((a, b) => b.date.localeCompare(a.date)),
    [localExpenseChanges]
  );

  const localIncomeUpserts = useMemo(
    () =>
      [...localIncomeChanges]
        .filter((c) => c.action === 'upsert')
        .sort((a, b) => b.date.localeCompare(a.date)),
    [localIncomeChanges]
  );

  const milkPricePerLiter = loadSavedMilkPrice();
  const totalPendingCount =
    localExpenseChanges.length + localIncomeChanges.length;

  const isLoadingAnyDrive =
    isLoadingDriveExpenses || isLoadingDriveIncomes || isLoadingDriveMilk;
  const anyDriveLoaded =
    driveExpensesLoaded || driveIncomesLoaded || driveMilkLoaded;

  const latestSyncTimestamp = useMemo(() => {
    const timestamps = [
      syncState.lastExpensesSyncAt,
      syncState.lastIncomesSyncAt,
      syncState.lastMilkSyncAt,
    ].filter((t): t is string => Boolean(t));
    if (timestamps.length === 0) return undefined;
    return timestamps.sort((a, b) => b.localeCompare(a))[0];
  }, [
    syncState.lastExpensesSyncAt,
    syncState.lastIncomesSyncAt,
    syncState.lastMilkSyncAt,
  ]);

  // Resumen mensual separado (Drive + pendientes locales) por mes:
  // Ingresos (venta automática de leche + otros ingresos registrados) vs Gastos
  const monthlySummaries = useMemo(() => {
    const map = new Map<
      string,
      {
        month: string;
        milkLiters: number;
        milkIncome: number;
        otherIncome: number;
        otherIncomeCount: number;
        incomeTotal: number;
        expenseTotal: number;
        expenseCount: number;
      }
    >();

    const ensureMonth = (month: string) => {
      if (!month || !/^\d{4}-\d{2}$/.test(month)) return null;
      let entry = map.get(month);
      if (!entry) {
        entry = {
          month,
          milkLiters: 0,
          milkIncome: 0,
          otherIncome: 0,
          otherIncomeCount: 0,
          incomeTotal: 0,
          expenseTotal: 0,
          expenseCount: 0,
        };
        map.set(month, entry);
      }
      return entry;
    };

    ensureMonth(currentMonth);

    for (const m of milkRecords) {
      const entry = ensureMonth(m.date.slice(0, 7));
      if (entry) {
        entry.milkLiters += m.liters;
      }
    }

    for (const r of driveExpenses) {
      const entry = ensureMonth(r.date.slice(0, 7));
      if (entry) {
        entry.expenseTotal += r.amount;
        entry.expenseCount += 1;
      }
    }
    for (const r of localExpenseUpserts) {
      const entry = ensureMonth(r.date.slice(0, 7));
      if (entry) {
        entry.expenseTotal += r.amount;
        entry.expenseCount += 1;
      }
    }

    for (const r of driveIncomes) {
      const entry = ensureMonth(r.date.slice(0, 7));
      if (entry) {
        entry.otherIncome += r.amount;
        entry.otherIncomeCount += 1;
      }
    }
    for (const r of localIncomeUpserts) {
      const entry = ensureMonth(r.date.slice(0, 7));
      if (entry) {
        entry.otherIncome += r.amount;
        entry.otherIncomeCount += 1;
      }
    }

    for (const entry of map.values()) {
      entry.milkIncome = Math.round(entry.milkLiters * milkPricePerLiter);
      entry.incomeTotal = entry.milkIncome + entry.otherIncome;
    }

    return Array.from(map.values()).sort((a, b) =>
      b.month.localeCompare(a.month)
    );
  }, [
    currentMonth,
    driveExpenses,
    driveIncomes,
    localExpenseUpserts,
    localIncomeUpserts,
    milkPricePerLiter,
    milkRecords,
  ]);

  const activeSummary = useMemo(() => {
    if (selectedMonth === 'all') {
      return monthlySummaries.reduce(
        (acc, m) => ({
          milkLiters: acc.milkLiters + m.milkLiters,
          milkIncome: acc.milkIncome + m.milkIncome,
          otherIncome: acc.otherIncome + m.otherIncome,
          otherIncomeCount: acc.otherIncomeCount + m.otherIncomeCount,
          incomeTotal: acc.incomeTotal + m.incomeTotal,
          expenseTotal: acc.expenseTotal + m.expenseTotal,
          expenseCount: acc.expenseCount + m.expenseCount,
        }),
        {
          milkLiters: 0,
          milkIncome: 0,
          otherIncome: 0,
          otherIncomeCount: 0,
          incomeTotal: 0,
          expenseTotal: 0,
          expenseCount: 0,
        }
      );
    }
    const found = monthlySummaries.find((m) => m.month === selectedMonth);
    return (
      found || {
        milkLiters: 0,
        milkIncome: 0,
        otherIncome: 0,
        otherIncomeCount: 0,
        incomeTotal: 0,
        expenseTotal: 0,
        expenseCount: 0,
      }
    );
  }, [monthlySummaries, selectedMonth]);

  // Agrupación separada por mes para el historial de Google Drive
  const monthlyDriveGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch = (concept: string, date: string) =>
      !q || concept.toLowerCase().includes(q) || date.includes(q);

    const monthSet = new Set<string>();
    for (const e of driveExpenses) {
      const ym = e.date.slice(0, 7);
      if (
        (selectedMonth === 'all' || ym === selectedMonth) &&
        matchesSearch(e.concept, e.date)
      ) {
        monthSet.add(ym);
      }
    }
    for (const i of driveIncomes) {
      const ym = i.date.slice(0, 7);
      if (
        (selectedMonth === 'all' || ym === selectedMonth) &&
        matchesSearch(i.concept, i.date)
      ) {
        monthSet.add(ym);
      }
    }

    return Array.from(monthSet)
      .sort((a, b) => b.localeCompare(a))
      .map((month) => {
        const incomes = driveIncomes
          .filter(
            (r) => r.date.slice(0, 7) === month && matchesSearch(r.concept, r.date)
          )
          .sort((a, b) => {
            const cmp = b.date.localeCompare(a.date);
            return cmp !== 0 ? cmp : b.createdAt.localeCompare(a.createdAt);
          });

        const expenses = driveExpenses
          .filter(
            (r) => r.date.slice(0, 7) === month && matchesSearch(r.concept, r.date)
          )
          .sort((a, b) => {
            const cmp = b.date.localeCompare(a.date);
            return cmp !== 0 ? cmp : b.createdAt.localeCompare(a.createdAt);
          });

        const incomeTotal = incomes.reduce((sum, r) => sum + r.amount, 0);
        const expenseTotal = expenses.reduce((sum, r) => sum + r.amount, 0);

        return {
          month,
          incomes,
          expenses,
          incomeTotal,
          expenseTotal,
        };
      })
      .filter((g) => {
        if (historyTypeFilter === 'income') return g.incomes.length > 0;
        if (historyTypeFilter === 'expense') return g.expenses.length > 0;
        return g.incomes.length > 0 || g.expenses.length > 0;
      });
  }, [
    driveExpenses,
    driveIncomes,
    historyTypeFilter,
    searchQuery,
    selectedMonth,
  ]);

  const resetForm = (nextType?: FormEntryType) => {
    if (nextType) {
      setEntryType(nextType);
    }
    setEditingLocalId(null);
    setSelectedExpenseCategory(null);
    setSelectedIncomeCategory(null);
    setCustomNameInput('');
    setAmountInput('');
    setDateInput(getTodayLocalISO());
    setErrorMsg(null);
  };

  const handleSwitchEntryType = (nextType: FormEntryType) => {
    if (nextType === entryType) return;
    resetForm(nextType);
  };

  const validateInput = () => {
    const isExpense = entryType === 'expense';
    const selectedCategory = isExpense
      ? selectedExpenseCategory
      : selectedIncomeCategory;

    if (!selectedCategory) {
      setErrorMsg(
        isExpense
          ? 'Selecciona el tipo de gasto.'
          : 'Selecciona el tipo de ingreso.'
      );
      return null;
    }

    const customMarker = isExpense ? 'Otra' : 'Otro';
    let concept: string = selectedCategory;
    let customName: string | undefined;
    if (selectedCategory === customMarker) {
      const cleanCustom = customNameInput.trim();
      if (!cleanCustom) {
        setErrorMsg(
          isExpense
            ? 'Escribe cuál es el gasto en el campo correspondiente.'
            : 'Escribe cuál es el ingreso en el campo correspondiente.'
        );
        return null;
      }
      concept = cleanCustom;
      customName = cleanCustom;
    }

    const normalizedAmount = amountInput
      .replace(/\s+/g, '')
      .replace(',', '.')
      .trim();
    const parsedAmount = Number(normalizedAmount);
    if (!normalizedAmount || Number.isNaN(parsedAmount) || parsedAmount <= 0) {
      setErrorMsg(
        isExpense
          ? 'Ingresa un valor válido del gasto mayor a 0.'
          : 'Ingresa un valor válido del ingreso mayor a 0.'
      );
      return null;
    }

    if (!dateInput || !/^\d{4}-\d{2}-\d{2}$/.test(dateInput)) {
      setErrorMsg('Selecciona una fecha válida.');
      return null;
    }

    setErrorMsg(null);
    return {
      kind: entryType,
      localId: editingLocalId || undefined,
      date: dateInput,
      category: selectedCategory,
      customName,
      concept,
      amount: Math.round(parsedAmount * 100) / 100,
    };
  };

  const handleSaveOnly = (e: React.FormEvent) => {
    e.preventDefault();
    const valid = validateInput();
    if (!valid) return;
    if (valid.kind === 'expense') {
      onSaveLocalExpense({
        localId: valid.localId,
        date: valid.date,
        category: valid.category as ExpenseCategory,
        customName: valid.customName,
        concept: valid.concept,
        amount: valid.amount,
      });
    } else {
      onSaveLocalIncome({
        localId: valid.localId,
        date: valid.date,
        category: valid.category as IncomeCategory,
        customName: valid.customName,
        concept: valid.concept,
        amount: valid.amount,
      });
    }
    resetForm();
  };

  const handleSaveAndSync = () => {
    const selectedCategory =
      entryType === 'expense'
        ? selectedExpenseCategory
        : selectedIncomeCategory;
    const hasDraft =
      selectedCategory !== null ||
      customNameInput.trim().length > 0 ||
      amountInput.trim().length > 0;

    if (hasDraft || editingLocalId) {
      const valid = validateInput();
      if (!valid) return;
      onSaveAndUpdateFinances(valid);
      resetForm();
    } else {
      onSaveAndUpdateFinances(undefined);
    }
  };

  const handleStartEditLocalExpense = (record: LocalExpenseChange) => {
    setEntryType('expense');
    setEditingLocalId(record.id);
    setSelectedExpenseCategory(record.category);
    setSelectedIncomeCategory(null);
    setCustomNameInput(
      record.category === 'Otra' ? record.customName || record.concept : ''
    );
    setAmountInput(String(record.amount));
    setDateInput(record.date);
    setErrorMsg(null);
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const handleStartEditLocalIncome = (record: LocalIncomeChange) => {
    setEntryType('income');
    setEditingLocalId(record.id);
    setSelectedIncomeCategory(record.category);
    setSelectedExpenseCategory(null);
    setCustomNameInput(
      record.category === 'Otro' ? record.customName || record.concept : ''
    );
    setAmountInput(String(record.amount));
    setDateInput(record.date);
    setErrorMsg(null);
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const activeCategorySelected =
    entryType === 'expense'
      ? selectedExpenseCategory !== null
      : selectedIncomeCategory !== null;

  const isCustomSelected =
    (entryType === 'expense' && selectedExpenseCategory === 'Otra') ||
    (entryType === 'income' && selectedIncomeCategory === 'Otro');

  if (isWorkerMode) {
    return null;
  }

  const activePeriodLabel =
    selectedMonth === 'all'
      ? 'Todos los meses'
      : formatMonthYearSpanish(selectedMonth);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
      {/* Formulario de gastos e ingresos */}
      <section
        aria-labelledby="expenses-form-heading"
        className="rounded-2xl border border-[#E2E6DF] bg-white p-5 sm:p-6 lg:col-span-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="expenses-form-heading"
              className="text-xl font-bold tracking-tight text-[#18221B]"
            >
              {editingLocalId
                ? entryType === 'expense'
                  ? 'Editar gasto pendiente'
                  : 'Editar ingreso pendiente'
                : entryType === 'expense'
                  ? 'Registrar gasto'
                  : 'Registrar ingreso'}
            </h2>
            <p className="mt-1 text-sm text-[#526056]">
              Registra gastos e ingresos por fecha para consultar el resumen de
              cada mes por separado. Solo visible para el propietario.
            </p>
          </div>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E9F2EC] text-[#1B4332]">
            <Receipt className="h-5 w-5" aria-hidden="true" />
          </div>
        </div>

        {/* Selector Gasto / Ingreso */}
        <div
          role="group"
          aria-label="Tipo de movimiento"
          className="mt-5 grid grid-cols-2 gap-2 rounded-xl bg-[#F3F5F0] p-1"
        >
          <button
            type="button"
            onClick={() => handleSwitchEntryType('expense')}
            aria-pressed={entryType === 'expense'}
            className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-semibold transition-colors ${
              entryType === 'expense'
                ? 'bg-white text-[#18221B] shadow-xs'
                : 'text-[#526056] hover:text-[#18221B]'
            }`}
          >
            <ArrowDownCircle
              className="h-4 w-4 shrink-0 text-amber-700"
              aria-hidden="true"
            />
            <span>Gasto</span>
          </button>
          <button
            type="button"
            onClick={() => handleSwitchEntryType('income')}
            aria-pressed={entryType === 'income'}
            className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-semibold transition-colors ${
              entryType === 'income'
                ? 'bg-white text-[#1B4332] shadow-xs'
                : 'text-[#526056] hover:text-[#18221B]'
            }`}
          >
            <ArrowUpCircle
              className="h-4 w-4 shrink-0 text-[#1B4332]"
              aria-hidden="true"
            />
            <span>Ingreso</span>
          </button>
        </div>

        <form onSubmit={handleSaveOnly} className="mt-5 space-y-5">
          {entryType === 'expense' ? (
            <fieldset className="space-y-2.5">
              <legend className="text-sm font-semibold text-[#18221B]">
                Tipo de gasto
              </legend>
              <div className="grid grid-cols-2 gap-2">
                {EXPENSE_CATEGORIES.map((category) => {
                  const active = selectedExpenseCategory === category;
                  return (
                    <button
                      key={category}
                      type="button"
                      onClick={() => {
                        setSelectedExpenseCategory(category);
                        if (category !== 'Otra') {
                          setCustomNameInput('');
                        }
                        if (errorMsg) setErrorMsg(null);
                      }}
                      aria-pressed={active}
                      className={`flex min-h-[46px] items-center justify-center rounded-xl border px-3 py-2 text-center text-sm font-semibold transition-colors ${
                        category === 'Otra' ? 'col-span-2' : ''
                      } ${
                        active
                          ? 'border-[#1B4332] bg-[#1B4332] text-white'
                          : 'border-[#D4DBD0] bg-[#F7F8F5] text-[#2A362D] hover:bg-[#EEF2EB]'
                      }`}
                    >
                      {category}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ) : (
            <fieldset className="space-y-2.5">
              <legend className="text-sm font-semibold text-[#18221B]">
                Tipo de ingreso
              </legend>
              <div className="grid grid-cols-2 gap-2">
                {INCOME_CATEGORIES.map((category) => {
                  const active = selectedIncomeCategory === category;
                  return (
                    <button
                      key={category}
                      type="button"
                      onClick={() => {
                        setSelectedIncomeCategory(category);
                        if (category !== 'Otro') {
                          setCustomNameInput('');
                        }
                        if (errorMsg) setErrorMsg(null);
                      }}
                      aria-pressed={active}
                      className={`flex min-h-[46px] items-center justify-center rounded-xl border px-3 py-2 text-center text-sm font-semibold transition-colors ${
                        category === 'Otro' ? 'col-span-2' : ''
                      } ${
                        active
                          ? 'border-[#1B4332] bg-[#1B4332] text-white'
                          : 'border-[#D4DBD0] bg-[#F7F8F5] text-[#2A362D] hover:bg-[#EEF2EB]'
                      }`}
                    >
                      {category}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          )}

          {isCustomSelected && (
            <div>
              <label
                htmlFor="expense-custom-name"
                className="block text-sm font-semibold text-[#18221B]"
              >
                {entryType === 'expense' ? '¿Cuál gasto?' : '¿Cuál ingreso?'}
              </label>
              <input
                id="expense-custom-name"
                type="text"
                placeholder={
                  entryType === 'expense'
                    ? 'Ej. Reparación cerca eléctrica'
                    : 'Ej. Venta de abono orgánico'
                }
                value={customNameInput}
                onChange={(e) => {
                  setCustomNameInput(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                className="mt-2 h-12 w-full rounded-xl border border-[#CED6CA] bg-[#FBFDF9] px-4 text-base font-medium text-[#18221B] placeholder:text-sm placeholder:font-normal placeholder:text-[#849287] focus:border-[#1B4332] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1B4332]/15"
              />
            </div>
          )}

          {activeCategorySelected && (
            <>
              <div>
                <label
                  htmlFor="expense-amount"
                  className="block text-sm font-semibold text-[#18221B]"
                >
                  {entryType === 'expense'
                    ? 'Valor del gasto ($)'
                    : 'Valor del ingreso ($)'}
                </label>
                <div className="relative mt-2">
                  <span className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-base font-bold text-[#526056]">
                    $
                  </span>
                  <input
                    id="expense-amount"
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min="1"
                    placeholder={
                      entryType === 'expense' ? 'Ej. 120000' : 'Ej. 1850000'
                    }
                    value={amountInput}
                    onChange={(e) => {
                      setAmountInput(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    className="font-mono-tabular h-12 w-full rounded-xl border border-[#CED6CA] bg-[#FBFDF9] pl-9 pr-4 text-lg font-semibold text-[#18221B] placeholder:font-sans placeholder:text-sm placeholder:font-normal placeholder:text-[#849287] focus:border-[#1B4332] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1B4332]/15"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="expense-date"
                  className="block text-sm font-semibold text-[#18221B]"
                >
                  {entryType === 'expense'
                    ? 'Fecha del gasto'
                    : 'Fecha del ingreso'}
                </label>
                <input
                  id="expense-date"
                  type="date"
                  max={todayISO}
                  value={dateInput}
                  onChange={(e) => {
                    setDateInput(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  className="font-mono-tabular mt-2 h-12 w-full rounded-xl border border-[#CED6CA] bg-[#FBFDF9] px-4 text-sm font-semibold text-[#18221B] focus:border-[#1B4332] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1B4332]/15"
                />
              </div>
            </>
          )}

          {errorMsg && (
            <p
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-800"
            >
              {errorMsg}
            </p>
          )}

          <div className="space-y-2.5 pt-1">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="submit"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-[#1B4332] bg-white px-4 text-sm font-semibold text-[#1B4332] transition-colors hover:bg-[#E9F2EC] active:scale-[0.99] whitespace-nowrap"
              >
                <HardDrive className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Guardar</span>
              </button>

              <button
                type="button"
                onClick={handleSaveAndSync}
                disabled={isSyncing}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#1B4332] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#143325] active:scale-[0.99] disabled:opacity-60 whitespace-nowrap"
              >
                <CloudUpload className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {isSyncing ? 'Actualizando...' : 'Guardar y actualizar'}
                </span>
              </button>
            </div>

            {(editingLocalId || activeCategorySelected) && (
              <button
                type="button"
                onClick={() => resetForm()}
                className="h-11 w-full rounded-xl border border-[#D4DBD0] bg-[#F7F8F5] text-sm font-semibold text-[#3A473D] hover:bg-[#EEF2EB]"
              >
                {editingLocalId ? 'Cancelar edición' : 'Limpiar selección'}
              </button>
            )}
          </div>
        </form>
      </section>

      {/* Resumen mensual separado, pendientes e historial en Drive */}
      <section
        aria-labelledby="expenses-history-heading"
        className="space-y-4 lg:col-span-7"
      >
        {/* Resumen mensual separado: Ingresos vs Gastos (la utilidad completa está en Gestión financiera) */}
        <div className="rounded-2xl border border-[#E2E6DF] bg-white p-5 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-base font-bold text-[#18221B]">
                Resumen mensual (Ingresos y Gastos separados)
              </h3>
              <p className="mt-0.5 text-xs text-[#526056]">
                Consulta los gastos e ingresos de cada mes por separado. Para
                ver la utilidad completa de la finca abre{' '}
                <button
                  type="button"
                  onClick={onOpenFinancialManagement}
                  className="font-semibold text-[#1B4332] underline"
                >
                  Gestión financiera
                </button>
                .
              </p>
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="finance-month-select" className="sr-only">
                Seleccionar mes
              </label>
              <div className="relative">
                <Calendar
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#526056]"
                  aria-hidden="true"
                />
                <select
                  id="finance-month-select"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="h-10 rounded-xl border border-[#CED6CA] bg-[#F7F8F5] pl-9 pr-8 text-xs font-semibold text-[#18221B] focus:border-[#1B4332] focus:bg-white focus:outline-none"
                >
                  <option value="all">Todos los meses</option>
                  {monthlySummaries.map((m) => (
                    <option key={m.month} value={m.month}>
                      {formatMonthYearSpanish(m.month)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-[#D4E6DA] bg-[#F4FAF6] p-3.5">
              <p className="text-xs font-semibold text-[#2D6A4F]">
                Ingresos totales · {activePeriodLabel}
              </p>
              <p className="font-mono-tabular mt-1 text-lg font-bold text-[#1B4332] sm:text-xl">
                {formatCOP(activeSummary.incomeTotal)}
              </p>
              <p className="mt-1 text-[11px] text-[#526056]">
                Leche:{' '}
                <span className="font-mono-tabular font-semibold text-[#1B4332]">
                  {formatCOP(activeSummary.milkIncome)}
                </span>{' '}
                (
                <span className="font-mono-tabular">
                  {activeSummary.milkLiters.toLocaleString('es-CO', {
                    maximumFractionDigits: 1,
                  })}{' '}
                  L
                </span>
                ) · Otros:{' '}
                <span className="font-mono-tabular font-semibold text-[#1B4332]">
                  {formatCOP(activeSummary.otherIncome)}
                </span>{' '}
                ({activeSummary.otherIncomeCount})
              </p>
            </div>

            <div className="rounded-xl border border-[#F0D9CE] bg-[#FDF7F4] p-3.5">
              <p className="text-xs font-semibold text-amber-900">
                Gastos · {activePeriodLabel}
              </p>
              <p className="font-mono-tabular mt-1 text-lg font-bold text-amber-950 sm:text-xl">
                {formatCOP(activeSummary.expenseTotal)}
              </p>
              <p className="mt-1 text-[11px] text-[#69786D]">
                {activeSummary.expenseCount}{' '}
                {activeSummary.expenseCount === 1 ? 'registro' : 'registros'}
              </p>
            </div>
          </div>

          <div className="mt-5 border-t border-[#EEF2EB] pt-4">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#526056]">
                Detalle separado mes por mes
              </h4>
              {selectedMonth !== 'all' && (
                <button
                  type="button"
                  onClick={() => setSelectedMonth('all')}
                  className="text-xs font-semibold text-[#1B4332] hover:underline"
                >
                  Ver todos los meses
                </button>
              )}
            </div>

            <div className="mt-2.5 divide-y divide-[#EEF2EB] rounded-xl border border-[#E2E6DF]">
              {monthlySummaries.map((item) => {
                const isSelected = selectedMonth === item.month;
                return (
                  <button
                    key={item.month}
                    type="button"
                    onClick={() =>
                      setSelectedMonth((prev) =>
                        prev === item.month ? 'all' : item.month
                      )
                    }
                    className={`flex w-full flex-col gap-2 px-4 py-3 text-left transition-colors sm:flex-row sm:items-center sm:justify-between ${
                      isSelected
                        ? 'bg-[#E9F2EC]'
                        : 'bg-white hover:bg-[#F7F8F5]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#18221B]">
                        {formatMonthYearSpanish(item.month)}
                      </p>
                      <p className="mt-0.5 text-xs text-[#526056]">
                        <span className="font-mono-tabular">
                          Leche:{' '}
                          {item.milkLiters.toLocaleString('es-CO', {
                            maximumFractionDigits: 1,
                          })}{' '}
                          L
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span>
                          {item.otherIncomeCount}{' '}
                          {item.otherIncomeCount === 1
                            ? 'otro ingreso'
                            : 'otros ingresos'}
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span>
                          {item.expenseCount}{' '}
                          {item.expenseCount === 1 ? 'gasto' : 'gastos'}
                        </span>
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-4 sm:text-right">
                      <div>
                        <p className="text-[11px] font-medium text-[#2D6A4F]">
                          Ingresos
                        </p>
                        <p className="font-mono-tabular text-sm font-bold text-[#1B4332]">
                          {formatCOP(item.incomeTotal)}
                        </p>
                        <p className="font-mono-tabular text-[10px] text-[#526056]">
                          Leche {formatCOP(item.milkIncome)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-medium text-amber-900">
                          Gastos
                        </p>
                        <p className="font-mono-tabular text-sm font-bold text-amber-950">
                          {formatCOP(item.expenseTotal)}
                        </p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Pendientes en memoria del celular (gastos e ingresos separados) */}
        <div className="rounded-2xl border border-[#E2E6DF] bg-white p-5 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-base font-bold text-[#18221B]">
                Movimientos pendientes en el celular ({totalPendingCount})
              </h3>
              <p className="mt-0.5 text-xs text-[#526056]">
                {totalPendingCount === 0
                  ? 'Memoria del celular limpia · Todos los gastos e ingresos subidos ya fueron liberados.'
                  : `${localIncomeUpserts.length} ingreso(s) y ${localExpenseUpserts.length} gasto(s) por subir a Drive.`}
              </p>
            </div>
            {totalPendingCount > 0 && (
              <button
                type="button"
                onClick={() => onSaveAndUpdateFinances(undefined)}
                disabled={isSyncing || !isOnline}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#1B4332] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#143325] disabled:opacity-50 whitespace-nowrap"
              >
                <CloudUpload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Subir y limpiar celular</span>
              </button>
            )}
          </div>

          {localIncomeUpserts.length > 0 && (
            <div className="mt-4">
              <p className="text-xs font-bold uppercase tracking-wider text-[#2D6A4F]">
                Ingresos pendientes ({localIncomeUpserts.length})
              </p>
              <div className="mt-2 divide-y divide-[#EEF2EB] border-t border-[#EEF2EB]">
                {localIncomeUpserts.map((record) => (
                  <div
                    key={record.id}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="text-sm font-bold text-[#18221B]">
                          {record.concept}
                        </span>
                        <span aria-hidden="true" className="text-[#849287]">
                          ·
                        </span>
                        <span className="font-mono-tabular text-sm font-bold text-[#1B4332]">
                          +{formatCOP(record.amount)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[#69786D]">
                        <span className="font-mono-tabular">
                          {formatDateSpanish(record.date)}
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span>
                          {formatMonthYearSpanish(record.date.slice(0, 7))}
                        </span>
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleStartEditLocalIncome(record)}
                        aria-label={`Editar ingreso pendiente ${record.concept}`}
                        className="flex h-11 w-11 items-center justify-center rounded-xl text-[#3A473D] hover:bg-[#EEF2EB]"
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteLocalIncome(record)}
                        aria-label={`Eliminar ingreso pendiente ${record.concept}`}
                        className="flex h-11 w-11 items-center justify-center rounded-xl text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {localExpenseUpserts.length > 0 && (
            <div className="mt-4">
              <p className="text-xs font-bold uppercase tracking-wider text-amber-900">
                Gastos pendientes ({localExpenseUpserts.length})
              </p>
              <div className="mt-2 divide-y divide-[#EEF2EB] border-t border-[#EEF2EB]">
                {localExpenseUpserts.map((record) => (
                  <div
                    key={record.id}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="text-sm font-bold text-[#18221B]">
                          {record.concept}
                        </span>
                        <span aria-hidden="true" className="text-[#849287]">
                          ·
                        </span>
                        <span className="font-mono-tabular text-sm font-bold text-amber-950">
                          -{formatCOP(record.amount)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[#69786D]">
                        <span className="font-mono-tabular">
                          {formatDateSpanish(record.date)}
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span>
                          {formatMonthYearSpanish(record.date.slice(0, 7))}
                        </span>
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleStartEditLocalExpense(record)}
                        aria-label={`Editar gasto pendiente ${record.concept}`}
                        className="flex h-11 w-11 items-center justify-center rounded-xl text-[#3A473D] hover:bg-[#EEF2EB]"
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteLocalExpense(record)}
                        aria-label={`Eliminar gasto pendiente ${record.concept}`}
                        className="flex h-11 w-11 items-center justify-center rounded-xl text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Historial mensual en Google Drive (separado por mes y por Ingresos / Gastos) */}
        <div className="rounded-2xl border border-[#E2E6DF] bg-white p-5 sm:p-6">
          <div
            className={`flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between ${
              showDriveHistory ? 'border-b border-[#EEF2EB] pb-4' : ''
            }`}
          >
            <div>
              <h2
                id="expenses-history-heading"
                className="text-lg font-bold text-[#18221B]"
              >
                Historial por mes en Google Drive (
                {driveExpenses.length + driveIncomes.length})
              </h2>
              <p className="mt-0.5 text-xs text-[#526056]">
                {latestSyncTimestamp
                  ? `Última actualización: ${formatDateTimeSpanish(
                      latestSyncTimestamp
                    )}`
                  : 'Consulta ingresos y gastos separados por cada mes desde Google Drive.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowDriveHistory((prev) => !prev)}
                aria-expanded={showDriveHistory}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#1B4332] bg-[#E9F2EC] px-3.5 py-2 text-xs font-semibold text-[#1B4332] hover:bg-[#dcebe1] whitespace-nowrap"
              >
                {showDriveHistory ? (
                  <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {showDriveHistory ? 'Ocultar lista' : 'Desplegar lista'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!anyDriveLoaded) setShowDriveHistory(true);
                  onLoadDriveFinances();
                }}
                disabled={!isOnline || isLoadingAnyDrive}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#1B4332] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#143325] disabled:opacity-50 whitespace-nowrap"
              >
                {isLoadingAnyDrive ? (
                  <RefreshCw
                    className="h-3.5 w-3.5 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <CloudDownload className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {isLoadingAnyDrive
                    ? 'Cargando...'
                    : anyDriveLoaded
                      ? 'Actualizar vista'
                      : 'Ver datos del Drive'}
                </span>
              </button>

              {(driveExpenses.length > 0 || localExpenseUpserts.length > 0) && (
                <button
                  type="button"
                  onClick={onDownloadExpensesExcel}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#D4DBD0] bg-white px-3 py-1.5 text-xs font-semibold text-[#2A362D] hover:bg-[#F7F8F5] whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Excel Gastos</span>
                </button>
              )}

              {(driveIncomes.length > 0 || localIncomeUpserts.length > 0) && (
                <button
                  type="button"
                  onClick={onDownloadIncomesExcel}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#D4DBD0] bg-white px-3 py-1.5 text-xs font-semibold text-[#1B4332] hover:bg-[#F7F8F5] whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Excel Ingresos</span>
                </button>
              )}
            </div>
          </div>

          {!showDriveHistory ? (
            <p className="mt-3 text-xs text-[#526056]">
              Lista oculta para mantener la página compacta. Pulsa{' '}
              <strong>Desplegar lista</strong> para ver los gastos e ingresos
              registrados.
            </p>
          ) : (
            <>

          {(driveExpenses.length > 0 || driveIncomes.length > 0) && (
            <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <div className="flex-1">
                <label htmlFor="expenses-filter" className="sr-only">
                  Filtrar gastos o ingresos por concepto o fecha
                </label>
                <input
                  id="expenses-filter"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filtrar por concepto o fecha (ej. Concentrado o 2026-12)..."
                  className="h-11 w-full rounded-xl border border-[#DCE2D8] bg-[#F7F8F5] px-3.5 text-sm text-[#18221B] placeholder:text-[#849287] focus:border-[#1B4332] focus:bg-white focus:outline-none"
                />
              </div>

              <div
                role="group"
                aria-label="Filtrar tipo en historial"
                className="grid grid-cols-3 gap-1 rounded-xl bg-[#F3F5F0] p-1 text-xs font-semibold"
              >
                <button
                  type="button"
                  onClick={() => setHistoryTypeFilter('both')}
                  className={`rounded-lg px-2.5 py-2 whitespace-nowrap ${
                    historyTypeFilter === 'both'
                      ? 'bg-white text-[#18221B] shadow-xs'
                      : 'text-[#526056]'
                  }`}
                >
                  Separados
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryTypeFilter('income')}
                  className={`rounded-lg px-2.5 py-2 whitespace-nowrap ${
                    historyTypeFilter === 'income'
                      ? 'bg-white text-[#1B4332] shadow-xs'
                      : 'text-[#526056]'
                  }`}
                >
                  Ingresos
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryTypeFilter('expense')}
                  className={`rounded-lg px-2.5 py-2 whitespace-nowrap ${
                    historyTypeFilter === 'expense'
                      ? 'bg-white text-amber-950 shadow-xs'
                      : 'text-[#526056]'
                  }`}
                >
                  Gastos
                </button>
              </div>
            </div>
          )}

          {!anyDriveLoaded ? (
            <div className="py-10 text-center">
              <p className="text-base font-semibold text-[#2A362D]">
                Registro privado mensual en Google Drive
              </p>
              <p className="mx-auto mt-1 max-w-md text-sm text-[#526056]">
                Los gastos e ingresos actualizados se borran del celular.
                Presiona <strong>Ver datos del Drive</strong> cuando quieras
                consultar el detalle mes por mes.
              </p>
            </div>
          ) : monthlyDriveGroups.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-base font-semibold text-[#2A362D]">
                {driveExpenses.length === 0 && driveIncomes.length === 0
                  ? 'Aún no hay gastos ni ingresos guardados en Drive'
                  : `No hay registros en ${activePeriodLabel} con ese filtro`}
              </p>
              <p className="mt-1 text-sm text-[#526056]">
                {driveExpenses.length === 0 && driveIncomes.length === 0
                  ? 'Registra un gasto o ingreso y presiona Guardar y actualizar.'
                  : 'Selecciona otro mes o limpia la búsqueda para ver todos los meses.'}
              </p>
            </div>
          ) : (
            <div className="mt-5 space-y-5">
              {monthlyDriveGroups.map((group) => (
                <div
                  key={group.month}
                  className="overflow-hidden rounded-xl border border-[#DCE2D8]"
                >
                  <div className="flex flex-col gap-1 border-b border-[#DCE2D8] bg-[#F7F8F5] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <h3 className="text-sm font-bold text-[#18221B]">
                      {formatMonthYearSpanish(group.month)}
                    </h3>
                    <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
                      <span className="font-mono-tabular text-[#1B4332]">
                        Ingresos: {formatCOP(group.incomeTotal)}
                      </span>
                      <span aria-hidden="true" className="text-[#B8C2B5]">
                        ·
                      </span>
                      <span className="font-mono-tabular text-amber-950">
                        Gastos: {formatCOP(group.expenseTotal)}
                      </span>
                    </div>
                  </div>

                  <div className="divide-y divide-[#EEF2EB] bg-white">
                    {historyTypeFilter !== 'expense' && (
                      <div className="p-4">
                        <div className="flex items-center justify-between">
                          <h4 className="text-xs font-bold uppercase tracking-wider text-[#2D6A4F]">
                            Ingresos de {formatMonthYearSpanish(group.month)} (
                            {group.incomes.length})
                          </h4>
                          <span className="font-mono-tabular text-xs font-bold text-[#1B4332]">
                            {formatCOP(group.incomeTotal)}
                          </span>
                        </div>

                        {group.incomes.length === 0 ? (
                          <p className="mt-2 text-xs text-[#69786D]">
                            Sin ingresos registrados en este mes.
                          </p>
                        ) : (
                          <div className="mt-2 divide-y divide-[#F1F4EE]">
                            {group.incomes.map((record) => (
                              <div
                                key={record.id}
                                className="flex items-center justify-between gap-3 py-2.5"
                              >
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-baseline gap-2">
                                    <span className="text-sm font-bold text-[#18221B]">
                                      {record.concept}
                                    </span>
                                    <span
                                      aria-hidden="true"
                                      className="text-[#849287]"
                                    >
                                      ·
                                    </span>
                                    <span className="font-mono-tabular text-sm font-bold text-[#1B4332]">
                                      +{formatCOP(record.amount)}
                                    </span>
                                  </div>
                                  <p className="mt-0.5 text-xs text-[#69786D]">
                                    <span className="font-mono-tabular">
                                      {formatDateSpanish(record.date)}
                                    </span>
                                    <span aria-hidden="true"> · </span>
                                    <span>Guardado en Drive</span>
                                  </p>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => onDeleteDriveIncome(record)}
                                  aria-label={`Eliminar ingreso ${record.concept} de Drive`}
                                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-red-700 transition-colors hover:bg-red-50"
                                >
                                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {historyTypeFilter !== 'income' && (
                      <div className="p-4">
                        <div className="flex items-center justify-between">
                          <h4 className="text-xs font-bold uppercase tracking-wider text-amber-900">
                            Gastos de {formatMonthYearSpanish(group.month)} (
                            {group.expenses.length})
                          </h4>
                          <span className="font-mono-tabular text-xs font-bold text-amber-950">
                            {formatCOP(group.expenseTotal)}
                          </span>
                        </div>

                        {group.expenses.length === 0 ? (
                          <p className="mt-2 text-xs text-[#69786D]">
                            Sin gastos registrados en este mes.
                          </p>
                        ) : (
                          <div className="mt-2 divide-y divide-[#F1F4EE]">
                            {group.expenses.map((record) => (
                              <div
                                key={record.id}
                                className="flex items-center justify-between gap-3 py-2.5"
                              >
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-baseline gap-2">
                                    <span className="text-sm font-bold text-[#18221B]">
                                      {record.concept}
                                    </span>
                                    <span
                                      aria-hidden="true"
                                      className="text-[#849287]"
                                    >
                                      ·
                                    </span>
                                    <span className="font-mono-tabular text-sm font-bold text-amber-950">
                                      -{formatCOP(record.amount)}
                                    </span>
                                  </div>
                                  <p className="mt-0.5 text-xs text-[#69786D]">
                                    <span className="font-mono-tabular">
                                      {formatDateSpanish(record.date)}
                                    </span>
                                    <span aria-hidden="true"> · </span>
                                    <span>Guardado en Drive</span>
                                  </p>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => onDeleteDriveExpense(record)}
                                  aria-label={`Eliminar gasto ${record.concept} de Drive`}
                                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-red-700 transition-colors hover:bg-red-50"
                                >
                                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
            </>
          )}
        </div>
      </section>
    </div>
  );
};
